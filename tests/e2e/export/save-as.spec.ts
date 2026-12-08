import { expect, test, type Page } from '@playwright/test'
import { unzipSync } from 'fflate'

import { CanvasHelper } from '#tests/helpers/canvas'

const SHOTS = process.env.LAWHA_UI_SHOTS

/** Files the app wrote through the save picker, by name, in the order of their writes. */
type Saved = Map<string, Uint8Array[]>

const latest = (saved: Saved, name: string) => saved.get(name)?.at(-1)
const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes)

/**
 * Stands in for the browser's save picker: each file it hands out records what the app writes to
 * it, under the name the picker was asked to suggest.
 */
async function recordSaves(page: Page): Promise<Saved> {
  const saved: Saved = new Map()
  await page.exposeFunction('recordSavedFile', (name: string, bytes: number[]) => {
    saved.set(name, [...(saved.get(name) ?? []), Uint8Array.from(bytes)])
  })
  await page.evaluate(() => {
    window.showSaveFilePicker = async (options) => {
      const name = options?.suggestedName ?? 'untitled'
      const record = Reflect.get(window, 'recordSavedFile')
      if (typeof record !== 'function') throw new Error('No recorder')
      // What the file holds, which the app reads back to watch it for changes.
      let contents = new Uint8Array()
      const handle = {
        kind: 'file',
        name,
        getFile: async () => new File([contents], name),
        queryPermission: async (): Promise<PermissionState> => 'granted',
        createWritable: async () => {
          const chunks: Uint8Array[] = []
          return {
            write: async (data: FileSystemWriteChunkType) => {
              if (!(data instanceof Uint8Array)) throw new Error('Unexpected write chunk')
              chunks.push(data)
            },
            close: async () => {
              const bytes = chunks.flatMap((chunk) => Array.from(chunk))
              contents = Uint8Array.from(bytes)
              await record(name, bytes)
            }
          }
        }
      }
      return handle as FileSystemFileHandle
    }
  })
  return saved
}

/** Opens `bytes` as the file `name` from the open picker, writable unless `permission` says not. */
async function openFile(
  page: Page,
  name: string,
  bytes: Uint8Array,
  permission: 'granted' | 'denied' = 'granted'
) {
  await page.evaluate(
    ({ name, bytes, permission }) => {
      const record = Reflect.get(window, 'recordSavedFile')
      if (typeof record !== 'function') throw new Error('No recorder')
      const file = new File([new Uint8Array(bytes)], name)
      const handle = {
        kind: 'file',
        name,
        getFile: async () => file,
        queryPermission: async (): Promise<PermissionState> =>
          permission === 'granted' ? 'granted' : 'prompt',
        requestPermission: async (): Promise<PermissionState> => permission,
        createWritable: async () => {
          const chunks: Uint8Array[] = []
          return {
            write: async (data: FileSystemWriteChunkType) => {
              if (!(data instanceof Uint8Array)) throw new Error('Unexpected write chunk')
              chunks.push(data)
            },
            close: async () =>
              record(
                name,
                chunks.flatMap((chunk) => Array.from(chunk))
              )
          }
        }
      }
      window.showOpenFilePicker = async () => [handle as FileSystemFileHandle]
    },
    { name, bytes: Array.from(bytes), permission }
  )
  await page.keyboard.press('ControlOrMeta+KeyO')
  // A file opened from another format is named with its extension, as Save writes to it.
  const shown = name.endsWith('.fig') ? name.slice(0, -'.fig'.length) : name
  await expect.poll(() => documentName(page), { timeout: 30_000 }).toBe(shown)
}

async function documentName(page: Page): Promise<string> {
  return page.evaluate(() => window.lawha?.getStore?.().state.documentName ?? '')
}

/** A card with a shape and Arabic text, so every format has something to keep. */
async function drawCard(page: Page) {
  await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    store.renameDocument('Poster')
    const card = store.createShape('FRAME', 80, 80, 320, 200)
    store.updateNode(card, { name: 'Card' })
    const badge = store.createShape('RECTANGLE', 100, 100, 120, 60)
    store.updateNode(badge, { name: 'Badge' })
  })
}

/** Adds a layer inside the page's first frame, which every format saves, or on the page. */
async function addLayer(page: Page, name: string) {
  await page.evaluate((layerName) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const frame = store.graph
      .getChildren(store.state.currentPageId)
      .find((node) => node.type === 'FRAME')
    const id = store.createShape('ELLIPSE', 10, 10, 30, 30, frame?.id)
    store.updateNode(id, { name: layerName })
  }, name)
}

async function layerNames(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) return []
    return [...store.graph.getAllNodes()].map((node) => node.name)
  })
}

async function unsaved(page: Page): Promise<boolean | undefined> {
  return page.evaluate(() => window.lawha?.getStore?.().hasUnsavedChanges())
}

function dialog(page: Page) {
  return page.getByRole('dialog')
}

/** Saves through File › Save As in the format `id`; returns the name the file was saved under. */
async function saveAs(page: Page, saved: Saved, id: string): Promise<string> {
  // Shortcuts wait until a closing dialog is gone.
  await expect(dialog(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Shift+KeyS')
  const formats = dialog(page).locator('[data-slot=save-as-formats]')
  await expect(formats).toBeVisible()
  await formats.locator(`[data-format="${id}"]`).click()
  const name = await dialog(page).getByLabel('File name').inputValue()
  const before = saved.get(name)?.length ?? 0
  await dialog(page).getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => saved.get(name)?.length ?? 0, { timeout: 30_000 }).toBeGreaterThan(before)
  await expect(dialog(page)).toBeHidden()
  return name
}

const startsWith = (bytes: Uint8Array | undefined, ...signature: number[]) =>
  !!bytes && signature.every((byte, index) => bytes[index] === byte)

/** Checks a saved file is a valid file of its format, by parsing what the format promises. */
function expectValidFile(id: string, bytes: Uint8Array | undefined) {
  expect(bytes?.length ?? 0).toBeGreaterThan(0)
  if (!bytes) return
  switch (id) {
    case 'fig':
      expect(text(bytes.subarray(0, 8))).toMatch(/^fig-kiwi|^PK/)
      break
    case 'pen': {
      const doc: unknown = JSON.parse(text(bytes))
      expect(doc).toMatchObject({ version: expect.any(String), children: expect.any(Array) })
      expect(text(bytes)).toContain('"Card"')
      break
    }
    case 'drawio':
      expect(text(bytes)).toContain('<mxfile')
      break
    case 'pdf':
    case 'pdf-print':
    case 'ai':
      expect(text(bytes.subarray(0, 5))).toBe('%PDF-')
      expect(text(bytes)).toContain('/Type /Page')
      break
    case 'svg':
      expect(text(bytes)).toMatch(/<svg[\s>]/)
      break
    case 'png': {
      expect(startsWith(bytes, 0x89, 0x50, 0x4e, 0x47)).toBe(true)
      const view = new DataView(bytes.buffer, bytes.byteOffset)
      expect(view.getUint32(16)).toBeGreaterThan(0)
      break
    }
    case 'jpg':
      expect(startsWith(bytes, 0xff, 0xd8, 0xff)).toBe(true)
      break
    case 'webp':
      expect(text(bytes.subarray(8, 12))).toBe('WEBP')
      break
    case 'psd': {
      expect(text(bytes.subarray(0, 4))).toBe('8BPS')
      const view = new DataView(bytes.buffer, bytes.byteOffset)
      expect(view.getUint32(14)).toBeGreaterThan(0)
      expect(view.getUint32(18)).toBeGreaterThan(0)
      break
    }
    case 'pptx':
      expect(Object.keys(unzipSync(bytes))).toContain('ppt/presentation.xml')
      break
    case 'handoff':
      expect(Object.keys(unzipSync(bytes)).length).toBeGreaterThan(0)
      break
    case 'html':
      expect(text(bytes)).toMatch(/<(div|html|body)/i)
      break
    default:
      expect(text(bytes)).toMatch(/[<>]/)
  }
}

/** Opens the editor with a card drawn and the save picker recording what is written. */
async function start(page: Page): Promise<Saved> {
  await page.goto('/?test')
  await new CanvasHelper(page).waitForInit()
  const saved = await recordSaves(page)
  await drawCard(page)
  return saved
}

test.describe('Save As', () => {
  test('saves a valid file in every format the dialog offers', async ({ page }) => {
    const saved = await start(page)
    test.setTimeout(300_000)
    await page.keyboard.press('ControlOrMeta+Shift+KeyS')
    const ids = await dialog(page)
      .locator('[data-format]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-format') ?? ''))
    await page.keyboard.press('Escape')
    expect(ids).toEqual(
      expect.arrayContaining(['fig', 'pen', 'drawio', 'pdf', 'psd', 'pptx', 'svg', 'png'])
    )

    for (const id of ids) {
      const name = await saveAs(page, saved, id)
      expect(name.endsWith(id === 'fig' ? '.fig' : '')).toBe(true)
      expectValidFile(id, latest(saved, name))
    }
  })

  test('the round-trip formats open again with their layers', async ({ page }) => {
    const saved = await start(page)
    test.setTimeout(180_000)
    for (const id of ['fig', 'pen', 'drawio']) {
      const name = await saveAs(page, saved, id)
      const bytes = latest(saved, name)
      if (!bytes) throw new Error(`Nothing saved as ${id}`)
      await openFile(page, `reopened.${id}`, bytes)
      if (id === 'drawio') {
        // draw.io keeps shapes and their labels rather than layer names.
        await expect.poll(async () => (await layerNames(page)).length).toBeGreaterThan(2)
      } else {
        await expect.poll(() => layerNames(page)).toEqual(expect.arrayContaining(['Card', 'Badge']))
      }
      await page.keyboard.press('ControlOrMeta+Shift+KeyS')
      await expect(dialog(page)).toBeVisible()
      await page.keyboard.press('Escape')
    }
  })

  test('Save As .pen makes Ctrl+S write .pen to that file', async ({ page }) => {
    const saved = await start(page)
    const name = await saveAs(page, saved, 'pen')
    expect(name).toBe('Poster.pen')
    expect(await documentName(page)).toBe('Poster.pen')
    await addLayer(page, 'Added after save')
    await page.keyboard.press('ControlOrMeta+KeyS')
    await expect.poll(() => saved.get(name)?.length ?? 0).toBe(2)
    expect(text(latest(saved, name))).toContain('"Added after save"')
    await expect.poll(() => unsaved(page)).toBe(false)
  })

  test('a format that loses content saves a copy and keeps where Save writes', async ({ page }) => {
    const saved = await start(page)
    const figName = await saveAs(page, saved, 'fig')
    const psdName = await saveAs(page, saved, 'psd')
    expect(psdName).toBe('Poster.psd')
    await addLayer(page, 'After the copy')
    await page.keyboard.press('ControlOrMeta+KeyS')
    await expect.poll(() => saved.get(figName)?.length ?? 0).toBe(2)
    expect(saved.get(psdName)?.length).toBe(1)
  })

  test('the dialog says what each format loses, in English and Arabic', async ({ page }) => {
    await start(page)
    await page.keyboard.press('ControlOrMeta+Shift+KeyS')
    await dialog(page).locator('[data-format="psd"]').click()
    await expect(dialog(page).getByLabel('File name')).toHaveValue('Poster.psd')
    await expect(dialog(page).locator('[data-loss]').first()).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/saveas-dialog-en.png` })
    await page.keyboard.press('Escape')

    await page.getByTestId('app-settings-trigger').click()
    await page.getByTestId('settings-language').click()
    await page.getByRole('option', { name: 'العربية' }).click()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('app-settings-dialog')).toBeHidden()
    await page.keyboard.press('ControlOrMeta+Shift+KeyS')
    await expect(dialog(page)).toContainText('حفظ باسم')
    await dialog(page).locator('[data-format="pptx"]').click()
    await expect(dialog(page).locator('[data-loss]').first()).toBeVisible()
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/saveas-dialog-ar.png` })
    await page.keyboard.press('Escape')
  })
})

test.describe('saving a file opened from another format', () => {
  for (const id of ['psd', 'pdf', 'pptx', 'ai', 'pen', 'drawio']) {
    test(`a .${id} file saves back to itself with the edit`, async ({ page }) => {
      const saved = await start(page)
      test.setTimeout(180_000)
      const source = latest(saved, await saveAs(page, saved, id))
      if (!source) throw new Error(`Nothing saved as ${id}`)
      const name = `opened.${id}`
      await openFile(page, name, source)
      expect(await documentName(page)).toBe(name)
      const before = (await layerNames(page)).length
      await addLayer(page, 'Edit')

      // Every format but .fig loses something, which Save says once before writing.
      await page.keyboard.press('ControlOrMeta+KeyS')
      await expect(dialog(page)).toContainText(name)
      if (SHOTS && id === 'psd') await page.screenshot({ path: `${SHOTS}/saveas-in-place-en.png` })
      await dialog(page).getByRole('button', { name: 'Save to the original file' }).click()
      await expect.poll(() => saved.get(name)?.length ?? 0, { timeout: 30_000 }).toBe(1)
      expectValidFile(id, latest(saved, name))
      await expect.poll(() => unsaved(page)).toBe(false)

      // Asked once per document: the next save writes without asking.
      await expect(dialog(page)).toHaveCount(0)
      await addLayer(page, 'Second edit')
      await page.keyboard.press('ControlOrMeta+KeyS')
      await expect.poll(() => saved.get(name)?.length ?? 0, { timeout: 30_000 }).toBe(2)

      const written = latest(saved, name)
      if (!written) throw new Error('Nothing written')
      await openFile(page, `check-${name}`, written)
      expect((await layerNames(page)).length).toBeGreaterThan(before)
    })
  }

  test('a file the browser will not let Lawha write opens Save As', async ({ page }) => {
    const saved = await start(page)
    const source = latest(saved, await saveAs(page, saved, 'pen'))
    if (!source) throw new Error('Nothing saved')
    await openFile(page, 'locked.pen', source, 'denied')
    await addLayer(page, 'Edit')
    await page.keyboard.press('ControlOrMeta+KeyS')
    const inPlace = dialog(page).getByRole('button', { name: 'Save to the original file' })
    await inPlace.click()
    await expect(dialog(page).locator('[data-slot=save-as-formats]')).toBeVisible()
    await expect(dialog(page).getByRole('alert')).toBeVisible()
    expect(saved.get('locked.pen')).toBeUndefined()
  })
})

test('the warning before saving in place reads in Arabic', async ({ page }) => {
  const saved = await start(page)
  const source = latest(saved, await saveAs(page, saved, 'psd'))
  if (!source) throw new Error('Nothing saved')
  await page.getByTestId('app-settings-trigger').click()
  await page.getByTestId('settings-language').click()
  await page.getByRole('option', { name: 'العربية' }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('app-settings-dialog')).toBeHidden()

  await openFile(page, 'ملصق.psd', source)
  await addLayer(page, 'Edit')
  await page.keyboard.press('ControlOrMeta+KeyS')
  await expect(dialog(page)).toContainText('الحفظ في ملصق.psd')
  await expect(dialog(page).locator('[data-loss]')).toHaveCount(3)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/saveas-in-place-ar.png` })
  await dialog(page).getByRole('button', { name: 'احفظ في الملف الأصلي' }).click()
  await expect.poll(() => saved.get('ملصق.psd')?.length ?? 0, { timeout: 30_000 }).toBe(1)
})
