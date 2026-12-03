import { expect, test } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'
import { buildLayers } from '#tests/helpers/canvas/move-driver'
import { findVanishedLayers } from '#tests/helpers/canvas/vanish'

/** How long the mocked font server holds the family's file back. */
const FONT_DELAY_MS = 3000

/**
 * A text set in a family the page does not have yet draws nothing until the family arrives. Its
 * fixed-size box does not change when it does, so the canvas must draw it again by itself.
 */
test('fixed-size text in a family that arrives late shows once it arrives', async ({ page }) => {
  let held = 0
  await page.route('**/NotoNaskhArabic-Regular.ttf', async (route) => {
    held++
    await new Promise<void>((resolve) => {
      setTimeout(resolve, FONT_DELAY_MS)
    })
    await route.continue()
  })
  await page.goto('/?test&no-rulers')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()

  const BLACK = { r: 0, g: 0, b: 0 }
  await buildLayers(page, [
    {
      key: 'latin',
      type: 'TEXT',
      x: 100,
      y: 100,
      width: 240,
      height: 40,
      text: 'Protein 8 g',
      fontFamily: 'Noto Naskh Arabic',
      color: BLACK
    },
    {
      key: 'arabic',
      type: 'TEXT',
      x: 700,
      y: 500,
      width: 240,
      height: 40,
      text: 'البروتين ٨ غ',
      fontFamily: 'Noto Naskh Arabic',
      color: BLACK
    }
  ])
  // Nothing moves, pans, or edits while the family is on its way.
  await expect
    .poll(() => findVanishedLayers(page), { timeout: FONT_DELAY_MS + 15_000, intervals: [250] })
    .toEqual([])
  expect(held).toBeGreaterThan(0)
  canvas.assertNoErrors()
})
