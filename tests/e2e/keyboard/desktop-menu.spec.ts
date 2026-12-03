import type { Page } from '@playwright/test'

import { expect, test } from '#tests/e2e/fixtures'
import { CanvasHelper } from '#tests/helpers/canvas'
import {
  installTauriClipboardMock,
  type TauriClipboardMock
} from '#tests/helpers/tauri/clipboard-mock'
import { emitNativeMenuCommand, emulatePlatform } from '#tests/helpers/tauri/menu-events'

/**
 * The desktop app on macOS: the page sees every key first, and the native menu gets a command
 * either from a click or from a key the page let through. Each shortcut must act exactly once.
 */
type DesktopEditor = { page: Page; canvas: CanvasHelper; ipc: TauriClipboardMock }

async function openDesktopEditor(
  page: Page,
  system: 'mac' | 'windows' = 'mac'
): Promise<DesktopEditor> {
  await emulatePlatform(page, system)
  const ipc = await installTauriClipboardMock(page)
  await page.goto('/')
  await page.getByTestId('home-new-design').click()
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  return { page, canvas, ipc }
}

/** Three overlapping rectangles, the bottom one selected; returns their ids bottom to top. */
async function stackOfThree({ page, canvas }: DesktopEditor): Promise<string[]> {
  await canvas.drawRect(100, 100, 60, 60)
  await canvas.drawRect(110, 110, 60, 60)
  await canvas.drawRect(120, 120, 60, 60)
  const ids = await layerOrder(page)
  await page.evaluate((id) => window.lawha?.getStore?.()?.select([id]), ids[0])
  await page.getByTestId('canvas-element').focus()
  return ids
}

function layerOrder(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return store.graph.getChildren(store.state.currentPageId).map((node) => node.id)
  })
}

/** A keydown as an Arabic layout types it: the character differs, the key position does not. */
function pressOnLayout(
  page: Page,
  init: Pick<KeyboardEventInit, 'key' | 'code' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>
): Promise<boolean> {
  return page.evaluate((init) => {
    const target = document.activeElement ?? document.body
    return !target.dispatchEvent(
      new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true, composed: true })
    )
  }, init)
}

async function focusPageField(page: Page) {
  await page.evaluate(() => {
    const field = document.createElement('input')
    field.dataset.testId = 'desktop-menu-field'
    document.body.append(field)
  })
  const field = page.getByTestId('desktop-menu-field')
  await field.focus()
  return field
}

test('⌘] moves the layer up once when the menu also reports the key', async ({ page }) => {
  const editor = await openDesktopEditor(page)
  const [bottom] = await stackOfThree(editor)

  await page.keyboard.press('Meta+BracketRight')
  // The page handled the key; a menu command for it arriving after must not move it again.
  await emitNativeMenuCommand(page, editor.ipc, 'selection.bringForward')

  expect((await layerOrder(page)).indexOf(bottom)).toBe(1)
})

test('Object → Bring Forward clicked in the menu acts while a page field has focus', async ({
  page
}) => {
  const editor = await openDesktopEditor(page)
  const [bottom] = await stackOfThree(editor)
  await focusPageField(page)

  await emitNativeMenuCommand(page, editor.ipc, 'selection.bringForward')

  expect((await layerOrder(page)).indexOf(bottom)).toBe(1)
})

test('⌘] typed in a page field leaves the layers alone, from the page and the menu', async ({
  page
}) => {
  const editor = await openDesktopEditor(page)
  const before = await stackOfThree(editor)
  const field = await focusPageField(page)

  await field.press('Meta+BracketRight')
  // WebKit hands a key the page did not handle to the menu.
  await emitNativeMenuCommand(page, editor.ipc, 'selection.bringForward')

  expect(await layerOrder(page)).toEqual(before)
})

test('Arrange keys follow the key position on an Arabic layout', async ({ page }) => {
  const editor = await openDesktopEditor(page)
  const [bottom] = await stackOfThree(editor)

  expect(await pressOnLayout(page, { key: 'د', code: 'BracketRight', metaKey: true })).toBe(true)
  expect((await layerOrder(page)).indexOf(bottom)).toBe(1)

  expect(await pressOnLayout(page, { key: 'د', code: 'BracketRight' })).toBe(true)
  expect((await layerOrder(page)).at(-1)).toBe(bottom)

  expect(await pressOnLayout(page, { key: 'ج', code: 'BracketLeft', metaKey: true })).toBe(true)
  expect((await layerOrder(page)).indexOf(bottom)).toBe(1)

  expect(await pressOnLayout(page, { key: 'ج', code: 'BracketLeft' })).toBe(true)
  expect((await layerOrder(page))[0]).toBe(bottom)
})

test('menu-only shortcuts run from the keyboard, on an Arabic layout too', async ({ page }) => {
  const editor = await openDesktopEditor(page)
  await stackOfThree(editor)
  await page.evaluate(() => window.lawha?.getStore?.()?.selectAll())
  await page.getByTestId('canvas-element').focus()

  // ⌥A, Align Left, where the Arabic layout types ش.
  expect(await pressOnLayout(page, { key: 'ش', code: 'KeyA', altKey: true })).toBe(true)
  const lefts = await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return [...store.state.selectedIds].map((id) => store.graph.getAbsoluteBounds(id).x)
  })
  expect(new Set(lefts).size).toBe(1)

  // The digit row types Arabic-Indic digits there; 5 still sets 50% opacity.
  expect(await pressOnLayout(page, { key: '٥', code: 'Digit5' })).toBe(true)
  await expect
    .poll(() =>
      page.evaluate(() => {
        const store = window.lawha?.getStore?.()
        return store?.selectedNodes.value.map((node) => node.opacity)
      })
    )
    .toEqual([0.5, 0.5, 0.5])
})

test('⌘B bolds a selected text layer without opening it', async ({ page }) => {
  const editor = await openDesktopEditor(page)
  await editor.canvas.selectTool('text')
  await editor.canvas.click(300, 300)
  await page.keyboard.type('Bold')
  await page.keyboard.press('Escape')
  await page.getByTestId('canvas-element').focus()
  const weight = () =>
    page.evaluate(() => window.lawha?.getStore?.()?.selectedNodes.value[0]?.fontWeight)
  expect(await weight()).toBe(400)

  await page.keyboard.press('Meta+KeyB')
  await emitNativeMenuCommand(page, editor.ipc, 'text.bold')

  expect(await weight()).toBe(700)
})

test('on Windows, reload and browser keys never reach WebView2, app keys still work', async ({
  page
}) => {
  const editor = await openDesktopEditor(page, 'windows')
  const [bottom] = await stackOfThree(editor)
  await focusPageField(page)

  // In a field the app leaves Ctrl+R and F5 alone; WebView2 would reload the editor.
  expect(await pressOnLayout(page, { key: 'r', code: 'KeyR', ctrlKey: true })).toBe(true)
  expect(await pressOnLayout(page, { key: 'F5', code: 'F5' })).toBe(true)
  expect(await pressOnLayout(page, { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true })).toBe(
    true
  )
  // Typing is untouched.
  expect(await pressOnLayout(page, { key: 'r', code: 'KeyR' })).toBe(false)

  await page.getByTestId('canvas-element').focus()
  expect(await pressOnLayout(page, { key: ']', code: 'BracketRight', ctrlKey: true })).toBe(true)
  expect((await layerOrder(page)).indexOf(bottom)).toBe(1)
})
