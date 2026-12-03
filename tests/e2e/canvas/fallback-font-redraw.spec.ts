import { expect, test, useEditorSetup } from '#tests/e2e/fixtures'
import { buildLayers } from '#tests/helpers/canvas/move-driver'
import { findVanishedLayers } from '#tests/helpers/canvas/vanish'

/**
 * Text whose script needs a fallback font draws nothing until the font arrives. Boxes of a fixed
 * size, as imported files keep them, do not change when it does, so the canvas must draw every
 * one of them again by itself, including texts that waited on a font another text asked for.
 */
const editor = useEditorSetup('/?test&no-rulers')

const BLACK = { r: 0, g: 0, b: 0 }

test('fixed-size Arabic texts show once their fallback font arrives', async () => {
  // The first page load in this file: no Arabic fallback has been fetched yet.
  await buildLayers(editor.page, [
    {
      key: 'a',
      type: 'TEXT',
      x: 100,
      y: 100,
      width: 240,
      height: 30,
      text: 'الدهون',
      color: BLACK
    },
    {
      key: 'b',
      type: 'TEXT',
      x: 700,
      y: 500,
      width: 240,
      height: 30,
      text: 'الدهون',
      color: BLACK
    },
    {
      key: 'c',
      type: 'TEXT',
      x: 100,
      y: 600,
      width: 240,
      height: 30,
      text: 'الدهون',
      color: BLACK
    },
    {
      key: 'd',
      type: 'TEXT',
      x: 600,
      y: 120,
      width: 300,
      height: 30,
      text: 'الطاقة 250 kcal',
      color: BLACK
    }
  ])
  // No edit, pan, or zoom happens while waiting: only the arriving font may draw them.
  await expect
    .poll(() => findVanishedLayers(editor.page), { timeout: 20_000, intervals: [250] })
    .toEqual([])
  editor.canvas.assertNoErrors()
})
