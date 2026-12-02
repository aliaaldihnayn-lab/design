import type { Page } from '@playwright/test'
import { fromUint8Array } from 'js-base64'

import { expect, test, useEditorSetup } from '#tests/e2e/fixtures'
import { CanvasHelper } from '#tests/helpers/canvas'
import { openAppMenu } from '#tests/helpers/menu'

/**
 * Arrange (bring forward, send backward, bring to front, send to back) from every place it is
 * offered: the keys Figma uses, the canvas menu, the menu bar, and the command palette.
 */

const RED = { r: 1, g: 0, b: 0, a: 1 }
const BLUE = { r: 0, g: 0, b: 1, a: 1 }

/** Driver: overlapping rectangles A to D inside a frame, bottom first, with B selected. */
async function stackInFrame(page: Page) {
  await page.evaluate(
    ({ red, blue }) => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      const pageId = store.state.currentPageId
      for (const node of store.graph.getChildren(pageId)) store.graph.deleteNode(node.id)
      const solid = (color: typeof red) => [
        { type: 'SOLID' as const, color, opacity: 1, visible: true, blendMode: 'NORMAL' as const }
      ]
      const frame = store.graph.createNode('FRAME', pageId, {
        name: 'Card',
        x: 40,
        y: 40,
        width: 400,
        height: 400
      })
      const ids = ['A', 'B', 'C', 'D'].map(
        (name, index) =>
          store.graph.createNode('RECTANGLE', frame.id, {
            name,
            x: 40 + index * 40,
            y: 40 + index * 40,
            width: 100,
            height: 100,
            fills: solid(name === 'B' ? red : blue)
          }).id
      )
      store.state.zoom = 1
      store.state.panX = 0
      store.state.panY = 0
      store.select([ids[1] ?? ''])
      store.requestRender()
    },
    { red: RED, blue: BLUE }
  )
}

/** Probe: the frame's layers, bottom first. */
function stackOrder(page: Page) {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const frame = store.graph
      .getChildren(store.state.currentPageId)
      .find((node) => node.name === 'Card')
    return store.graph.getChildren(frame?.id ?? '').map((node) => node.name)
  })
}

/** Probe: the frame's layers as the layers panel lists them, front first. */
function panelOrder(page: Page) {
  return page
    .getByTestId('layers-panel')
    .getByTestId('layers-item')
    .allInnerTexts()
    .then((rows) => rows.map((row) => row.trim()).filter((row) => /^[A-D]$/.test(row)))
}

/** Probe: how many canvas pixels show B's red, which grows when B comes in front of C. */
async function redPixels(page: Page) {
  const box = await page.getByTestId('canvas-element').boundingBox()
  if (!box) throw new Error('Canvas not laid out')
  // C covers B from (160, 160); the square between shows whichever is in front.
  const shot = await page.screenshot({
    clip: { x: box.x + 165, y: box.y + 165, width: 50, height: 50 }
  })
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${base64}`)).blob()
    )
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')
    if (!context) throw new Error('2D context unavailable')
    context.drawImage(bitmap, 0, 0)
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height)
    let red = 0
    for (let index = 0; index < data.length; index += 4)
      if (data[index] > 200 && data[index + 1] < 60 && data[index + 2] < 60) red++
    return red / (bitmap.width * bitmap.height)
  }, fromUint8Array(shot))
}

test.describe('in English', () => {
  const editor = useEditorSetup()

  for (const [key, expected] of [
    ['ControlOrMeta+BracketRight', ['A', 'C', 'B', 'D']],
    ['ControlOrMeta+BracketLeft', ['B', 'A', 'C', 'D']],
    ['BracketRight', ['A', 'C', 'D', 'B']],
    ['BracketLeft', ['B', 'A', 'C', 'D']]
  ] as const) {
    test(`${key} arranges the selection, and one undo puts it back`, async () => {
      await stackInFrame(editor.page)
      await editor.canvas.waitForRender()

      await editor.page.keyboard.press(key)
      expect(await stackOrder(editor.page)).toEqual(expected)
      await expect.poll(() => panelOrder(editor.page)).toEqual([...expected].reverse())

      await editor.page.keyboard.press('ControlOrMeta+KeyZ')
      expect(await stackOrder(editor.page)).toEqual(['A', 'B', 'C', 'D'])
    })
  }

  test('the canvas draws the new order', async () => {
    await stackInFrame(editor.page)
    await editor.canvas.waitForRender()
    const behind = await redPixels(editor.page)

    await editor.page.keyboard.press('ControlOrMeta+BracketRight')
    await editor.canvas.waitForRender()
    await expect.poll(() => redPixels(editor.page)).toBeGreaterThan(behind + 0.1)
  })

  test('the selection at the front stays, and adds no undo step', async () => {
    await stackInFrame(editor.page)
    await editor.page.keyboard.press('BracketRight')
    await editor.page.keyboard.press('BracketRight')
    await editor.page.keyboard.press('ControlOrMeta+BracketRight')
    await editor.page.keyboard.press('ControlOrMeta+KeyZ')
    expect(await stackOrder(editor.page)).toEqual(['A', 'B', 'C', 'D'])
  })

  for (const [testId, expected] of [
    ['context-bring-forward', ['A', 'C', 'B', 'D']],
    ['context-bring-to-front', ['A', 'C', 'D', 'B']],
    ['context-send-backward', ['B', 'A', 'C', 'D']],
    ['context-send-to-back', ['B', 'A', 'C', 'D']]
  ] as const) {
    test(`the canvas menu's ${testId} arranges the layer clicked`, async () => {
      await stackInFrame(editor.page)
      await editor.canvas.waitForRender()
      // B's corner that no other layer covers.
      await editor.canvas.canvas.click({ position: { x: 130, y: 130 }, button: 'right' })
      await editor.page.getByTestId(testId).click()
      expect(await stackOrder(editor.page)).toEqual(expected)
    })
  }

  for (const [label, expected] of [
    [/^Bring forward/, ['A', 'C', 'B', 'D']],
    [/^Send to back/, ['B', 'A', 'C', 'D']]
  ] as const) {
    test(`the Object menu's ${label.source.slice(1)} arranges the selection`, async () => {
      await stackInFrame(editor.page)
      const menu = await openAppMenu(editor.page, 'Object')
      await menu.getByRole('menuitem', { name: label }).click()
      expect(await stackOrder(editor.page)).toEqual(expected)
    })
  }

  test('the command palette runs Bring to front', async () => {
    await stackInFrame(editor.page)
    await editor.page.keyboard.press('ControlOrMeta+KeyK')
    const palette = editor.page.getByRole('dialog', { name: 'Command palette' })
    await palette.getByRole('searchbox', { name: 'Search commands' }).fill('bring to front')
    await palette.getByRole('option', { name: /^Bring to front/ }).click()
    expect(await stackOrder(editor.page)).toEqual(['A', 'C', 'D', 'B'])
  })
})

test.describe('in Arabic', () => {
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw new Error('Browser test baseURL is required')
      await use({
        cookies: [],
        origins: [
          { origin: new URL(baseURL).origin, localStorage: [{ name: 'lawha-locale', value: 'ar' }] }
        ]
      })
    }
  })

  test('the bracket keys arrange layers on an Arabic keyboard, which types ج and د there', async ({
    page
  }) => {
    await page.goto('/?test')
    await new CanvasHelper(page).waitForInit()
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
    const keyboard = await page.context().newCDPSession(page)
    // The Arabic (101) layout's keys right of P: the shortcut follows the key, not its letter.
    const press = async (key: string, code: string, keyCode: number, modifiers: number) => {
      for (const type of ['keyDown', 'keyUp'] as const)
        await keyboard.send('Input.dispatchKeyEvent', {
          type,
          key,
          code,
          modifiers,
          windowsVirtualKeyCode: keyCode,
          ...(type === 'keyDown' && modifiers === 0 ? { text: key } : {})
        })
    }
    const mod = await page.evaluate(() => (/Mac/.test(navigator.platform) ? 4 : 2))

    await stackInFrame(page)
    await press('د', 'BracketRight', 221, mod)
    expect(await stackOrder(page)).toEqual(['A', 'C', 'B', 'D'])

    await stackInFrame(page)
    await press('ج', 'BracketLeft', 219, 0)
    expect(await stackOrder(page)).toEqual(['B', 'A', 'C', 'D'])

    await stackInFrame(page)
    await page
      .getByTestId('canvas-element')
      .click({ position: { x: 130, y: 130 }, button: 'right' })
    await page.getByTestId('context-bring-to-front').click()
    expect(await stackOrder(page)).toEqual(['A', 'C', 'D', 'B'])
  })
})

test.describe('an instance’s own layers', () => {
  const editor = useEditorSetup()

  /** Driver: a Card component with layers A and B, and an instance of it with its A selected. */
  async function selectInstanceLayer() {
    return editor.page.evaluate(() => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      const pageId = store.state.currentPageId
      for (const node of store.graph.getChildren(pageId)) store.graph.deleteNode(node.id)
      const component = store.graph.createNode('COMPONENT', pageId, {
        name: 'Card',
        width: 200,
        height: 200
      })
      for (const name of ['A', 'B'])
        store.graph.createNode('RECTANGLE', component.id, { name, width: 50, height: 50 })
      const instance = store.graph.createInstance(component.id, pageId, { x: 300 })
      if (!instance) throw new Error('No instance')
      const [layer] = store.graph.getChildren(instance.id)
      store.select([layer?.id ?? ''])
      store.requestRender()
      return { component: component.id, instance: instance.id }
    })
  }

  /** Probe: the instance's layers bottom first, its type, and what is selected. */
  function instanceState(instanceId: string) {
    return editor.page.evaluate((id) => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      return {
        type: store.graph.getNode(id)?.type,
        layers: store.graph.getChildren(id).map((node) => node.name),
        selected: [...store.state.selectedIds]
      }
    }, instanceId)
  }

  const notice = () => editor.page.locator('[data-slot="toast"]').filter({ hasText: 'Card' })

  test.afterEach(async () => {
    await editor.page.evaluate(() => {
      // Each test starts without the previous one's notice.
      document
        .querySelectorAll('[data-slot="toast"] [data-slot="toast-close"]')
        .forEach((close) => {
          if (close instanceof HTMLElement) close.click()
        })
    })
  })

  test('the Object menu offers no Arrange, and the key says why and offers the main component', async () => {
    const ids = await selectInstanceLayer()
    const menu = await openAppMenu(editor.page, 'Object')
    await expect(menu.getByRole('menuitem', { name: /^Bring to front/ })).toBeDisabled()
    await editor.page.keyboard.press('Escape')

    await editor.page.keyboard.press('BracketRight')
    expect((await instanceState(ids.instance)).layers).toEqual(['A', 'B'])
    await expect(notice()).toBeVisible()

    await notice().getByRole('button', { name: 'Go to main component' }).click()
    await expect
      .poll(async () => (await instanceState(ids.instance)).selected)
      .toEqual([ids.component])
  })

  test('detaching the instance from the notice lets the layer move', async () => {
    const ids = await selectInstanceLayer()
    await editor.page.keyboard.press('ControlOrMeta+BracketRight')
    await notice().getByRole('button', { name: 'Detach instance' }).click()
    expect((await instanceState(ids.instance)).type).toBe('FRAME')

    const [first] = await editor.page.evaluate((id) => {
      const store = window.lawha?.getStore?.()
      return store?.graph.getChildren(id).map((node) => node.id) ?? []
    }, ids.instance)
    await editor.page.evaluate((id) => window.lawha?.getStore?.()?.select([id]), first ?? '')
    await editor.page.keyboard.press('ControlOrMeta+BracketRight')
    expect((await instanceState(ids.instance)).layers).toEqual(['B', 'A'])
  })
})

test.describe('an instance’s own layers in Arabic', () => {
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw new Error('Browser test baseURL is required')
      await use({
        cookies: [],
        origins: [
          { origin: new URL(baseURL).origin, localStorage: [{ name: 'lawha-locale', value: 'ar' }] }
        ]
      })
    }
  })

  test('the notice and its actions are in Arabic', async ({ page }) => {
    await page.goto('/?test')
    await new CanvasHelper(page).waitForInit()
    await page.evaluate(() => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      const pageId = store.state.currentPageId
      const component = store.graph.createNode('COMPONENT', pageId, { name: 'Card' })
      for (const name of ['A', 'B']) store.graph.createNode('RECTANGLE', component.id, { name })
      const instance = store.graph.createInstance(component.id, pageId, { x: 300 })
      store.select([store.graph.getChildren(instance?.id ?? '')[0]?.id ?? ''])
    })
    await page.keyboard.press('BracketLeft')
    const notice = page.locator('[data-slot="toast"]').filter({ hasText: 'Card' })
    await expect(notice).toBeVisible()
    // Arabic copy around the component's name, and both ways forward, none left in English.
    await expect(notice.locator('[data-slot="toast-content"]')).toHaveText(/[\u0600-\u06FF]/)
    const actions = notice.locator('[data-slot="toast-actions"]').getByRole('button')
    await expect(actions).toHaveCount(2)
    await expect(actions.filter({ hasText: /[\u0600-\u06FF]/ })).toHaveCount(2)
  })
})
