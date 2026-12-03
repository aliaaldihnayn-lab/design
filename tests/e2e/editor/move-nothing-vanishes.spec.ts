import { expect, test, useEditorSetupWithClear } from '#tests/e2e/fixtures'
import { waitForSettledScene } from '#tests/helpers/canvas/color-space'
import { buildLayers, dragOnPage, type LayerSpec } from '#tests/helpers/canvas/move-driver'
import { findVanishedLayers, pixelsChangedByFullRedraw } from '#tests/helpers/canvas/vanish'

/**
 * Whatever moves, every layer still shows where the document puts it, and the canvas as it is
 * matches the canvas drawn again from scratch: no stale tile keeps a layer out or in its old place.
 */
const editor = useEditorSetupWithClear('/?test&no-rulers')

const RED = { r: 0.9, g: 0.1, b: 0.1 }
const BLUE = { r: 0.1, g: 0.3, b: 0.9 }
const WHITE = { r: 1, g: 1, b: 1 }
const GREEN = { r: 0.05, g: 0.45, b: 0.3 }

async function expectNothingVanished() {
  await waitForSettledScene(editor.page)
  await expect.poll(() => findVanishedLayers(editor.page)).toEqual([])
  expect(await pixelsChangedByFullRedraw(editor.page)).toBe(0)
  await expect.poll(() => findVanishedLayers(editor.page)).toEqual([])
}

async function select(...ids: string[]) {
  await editor.page.evaluate((selected) => window.lawha?.getStore?.().select(selected), ids)
}

async function setView(zoom: number, panX: number, panY: number) {
  await editor.page.evaluate(
    (view) => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      Object.assign(store.state, view)
      store.requestRepaint()
    },
    { zoom, panX, panY }
  )
}

/** Forty squares across and past the viewport, so moves cross tiles and its edges. */
function grid(): LayerSpec[] {
  return Array.from({ length: 40 }, (_, i) => ({
    key: `r${i}`,
    type: 'RECTANGLE' as const,
    x: (i % 8) * 150 - 200,
    y: Math.floor(i / 8) * 150 - 100,
    width: 80,
    height: 80,
    color: i % 2 ? RED : BLUE
  }))
}

test('layers moved across tiles, nudged, undone, and seen at other zooms stay drawn', async () => {
  const ids = await buildLayers(editor.page, grid())
  await expectNothingVanished()

  await select(ids.r9)
  await dragOnPage(editor.page, { x: -10, y: 90 }, { x: 900, y: 500 })
  await expectNothingVanished()

  // A fast drag of a few pixels.
  await dragOnPage(editor.page, { x: 950, y: 550 }, { x: 960, y: 555 }, { steps: 2 })
  await expectNothingVanished()

  await setView(0.4, 300, 200)
  await expectNothingVanished()
  await setView(1, 0, 0)
  await expectNothingVanished()

  for (let i = 0; i < 15; i++) await editor.page.keyboard.press('Shift+ArrowLeft')
  await expectNothingVanished()
  await editor.canvas.undo()
  await expectNothingVanished()
  await editor.canvas.redo()
  await expectNothingVanished()

  await editor.canvas.selectAll()
  await dragOnPage(editor.page, { x: 290, y: 90 }, { x: 330, y: 160 })
  await expectNothingVanished()
  await editor.canvas.undo()
  await expectNothingVanished()
})

test('turned layers, frames with children, and text in frames stay drawn as they move', async () => {
  const ids = await buildLayers(editor.page, [
    {
      key: 'turned',
      type: 'RECTANGLE',
      x: 100,
      y: 100,
      width: 120,
      height: 60,
      color: RED,
      rotation: 35
    },
    { key: 'frame', type: 'FRAME', x: 300, y: 80, width: 300, height: 200, color: WHITE },
    {
      key: 'square',
      type: 'RECTANGLE',
      parent: 'frame',
      x: 10,
      y: 10,
      width: 60,
      height: 60,
      color: BLUE
    },
    {
      key: 'latin',
      type: 'TEXT',
      parent: 'frame',
      x: 10,
      y: 140,
      width: 200,
      height: 30,
      text: 'Energy',
      color: GREEN
    }
  ])
  await expectNothingVanished()

  await select(ids.turned)
  await dragOnPage(editor.page, { x: 160, y: 130 }, { x: 160, y: 450 })
  await expectNothingVanished()

  await select(ids.frame)
  await dragOnPage(editor.page, { x: 450, y: 250 }, { x: 750, y: 450 })
  await expectNothingVanished()

  await select(ids.latin)
  await dragOnPage(editor.page, { x: 650, y: 435 }, { x: 690, y: 480 })
  await expectNothingVanished()

  await editor.canvas.undo()
  await editor.canvas.undo()
  await expectNothingVanished()
})
