import { expect, test, type Page } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'
import { openAppMenu } from '#tests/helpers/menu'

/** The view offset the scene is shown at, at zoom 1: canvas points are scene points plus it. */
const PAN = 50

/**
 * A card whose texts sit over shapes, a nested frame with a caption, a hidden and a locked text,
 * and two texts outside the card, one of them turned.
 */
function buildScene(page: Page) {
  return page.evaluate((pan) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const graph = store.graph
    const pageId = store.state.currentPageId
    const solid = (r: number, g: number, b: number) => ({
      type: 'SOLID' as const,
      color: { r, g, b, a: 1 },
      opacity: 1,
      visible: true
    })
    const card = graph.createNode('FRAME', pageId, {
      name: 'Card',
      x: 0,
      y: 0,
      width: 420,
      height: 320,
      fills: [solid(1, 1, 1)]
    })
    graph.createNode('RECTANGLE', card.id, {
      name: 'Background',
      width: 420,
      height: 320,
      fills: [solid(0.93, 0.94, 0.96)]
    })
    const title = graph.createNode('TEXT', card.id, {
      name: 'Title',
      x: 20,
      y: 20,
      width: 200,
      height: 28,
      text: 'عنوان المنتج',
      fontSize: 20
    })
    const badge = graph.createNode('RECTANGLE', card.id, {
      name: 'Badge',
      x: 20,
      y: 60,
      width: 120,
      height: 40,
      fills: [solid(0.9, 0.3, 0.3)]
    })
    graph.createNode('TEXT', card.id, {
      name: 'Price',
      x: 30,
      y: 68,
      width: 80,
      height: 24,
      text: '99 ر.س'
    })
    const inner = graph.createNode('FRAME', card.id, {
      name: 'Inner',
      x: 20,
      y: 120,
      width: 300,
      height: 170,
      fills: [solid(1, 1, 1)]
    })
    graph.createNode('TEXT', inner.id, {
      name: 'Caption',
      x: 10,
      y: 10,
      width: 160,
      height: 24,
      text: 'Caption'
    })
    graph.createNode('ELLIPSE', inner.id, {
      name: 'Dot',
      x: 180,
      y: 10,
      width: 60,
      height: 60,
      fills: [solid(0.2, 0.5, 0.9)]
    })
    graph.createNode('TEXT', inner.id, {
      name: 'Hidden',
      x: 10,
      y: 60,
      width: 120,
      height: 24,
      text: 'Hidden',
      visible: false
    })
    graph.createNode('TEXT', inner.id, {
      name: 'Locked',
      x: 10,
      y: 100,
      width: 120,
      height: 24,
      text: 'Locked',
      locked: true
    })
    graph.createNode('TEXT', pageId, {
      name: 'Loose',
      x: 500,
      y: 40,
      width: 160,
      height: 28,
      text: 'Loose'
    })
    graph.createNode('TEXT', pageId, {
      name: 'Turned',
      x: 520,
      y: 200,
      width: 160,
      height: 28,
      text: 'Turned',
      rotation: 30
    })
    store.state.zoom = 1
    store.state.panX = pan
    store.state.panY = pan
    store.clearSelection()
    store.requestRender()
    return { title: title.id, badge: badge.id }
  }, PAN)
}

function selection(page: Page) {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    return [...(store?.state.selectedIds ?? [])]
      .map((id) => store?.graph.getNode(id)?.name ?? '')
      .toSorted()
  })
}

function select(page: Page, id: string) {
  return page.evaluate((id) => window.lawha?.getStore?.().select([id]), id)
}

function selectOnly(page: Page) {
  return page.evaluate(() => window.lawha?.getStore?.().state.selectSimilar.only)
}

let canvas: CanvasHelper
let ids: Awaited<ReturnType<typeof buildScene>>

test.beforeEach(async ({ page }) => {
  await page.goto('/?test')
  canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  await canvas.clearCanvas()
  ids = await buildScene(page)
  await canvas.waitForRender()
})

test('Select same › Same type from the canvas menu selects every text and nothing else', async ({
  page
}) => {
  await select(page, ids.title)
  await page.getByTestId('canvas-element').click({
    position: { x: PAN + 120, y: PAN + 34 },
    button: 'right'
  })
  await page.getByRole('menuitem', { name: 'Select same' }).hover()
  await page.getByRole('menuitem', { name: 'Same type' }).click()
  await expect.poll(() => selection(page)).toEqual(['Caption', 'Loose', 'Price', 'Title', 'Turned'])
})

test('Select similar’s shortcut selects the layers of the selection’s type', async ({ page }) => {
  await select(page, ids.badge)
  await canvas.click(PAN + 80, PAN + 64)
  await page.keyboard.press('ControlOrMeta+Alt+KeyA')
  await expect.poll(() => selection(page)).toEqual(['Background', 'Badge'])
})

test('an ⌥⇧ marquee over shapes and frames picks only texts, at any depth', async ({ page }) => {
  await select(page, ids.title)
  const box = await page.getByTestId('canvas-element').boundingBox()
  if (!box) throw new Error('No canvas')
  // From the card's background, over the badge, the nested frame and the shapes in it.
  await page.mouse.move(box.x + PAN + 410, box.y + PAN + 310)
  await page.keyboard.down('Alt')
  await page.keyboard.down('Shift')
  await page.mouse.down()
  await page.mouse.move(box.x + PAN + 5, box.y + PAN + 5, { steps: 10 })
  const hint = page.getByTestId('select-only-hint')
  await expect(hint).toBeVisible()
  await expect(hint).toContainText('Text')
  await expect(hint).toContainText('3 layers')
  await page.mouse.up()
  await page.keyboard.up('Shift')
  await page.keyboard.up('Alt')
  await expect(hint).toBeHidden()
  // The hidden and locked texts stay out, and so does every shape and frame the area covers.
  expect(await selection(page)).toEqual(['Caption', 'Price', 'Title'])
})

test('Edit › Select only › Text makes a plain marquee pick texts until it is turned off', async ({
  page
}) => {
  const menu = await openAppMenu(page, 'Edit')
  await menu.getByRole('menuitem', { name: 'Select only' }).hover()
  await page.getByRole('menuitemcheckbox', { name: 'Text', exact: true }).click()
  await expect.poll(() => selectOnly(page)).toBe('text')
  const chip = page.getByTestId('select-only-chip')
  await expect(chip).toBeVisible()

  // A drag starting on the card, which the filter skips, marquees rather than moving it.
  await canvas.drag(PAN + 400, PAN + 300, PAN + 700, PAN + 20)
  await expect.poll(() => selection(page)).toEqual(['Loose', 'Turned'])
  await canvas.drag(PAN + 720, PAN + 340, PAN - 10, PAN - 10)
  await expect.poll(() => selection(page)).toEqual(['Caption', 'Loose', 'Price', 'Title', 'Turned'])

  await chip.getByRole('button', { name: 'Select all layers again' }).click()
  await expect(chip).toBeHidden()
  expect(await selectOnly(page)).toBe('all')
  await canvas.click(PAN + 800, PAN + 400)
  await canvas.drag(PAN + 720, PAN + 340, PAN - 10, PAN - 10)
  await expect.poll(() => selection(page)).toEqual(['Card', 'Loose', 'Turned'])
})
