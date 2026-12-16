import { expect, test, type Page } from '@playwright/test'

import { heavyBrochureHTML } from '#tests/fixtures/pdf/generators/heavy-brochure'
import { CanvasHelper } from '#tests/helpers/canvas'
import {
  measureInputLatency,
  moveFramesDrawnFromRecordedPage
} from '#tests/helpers/performance/latency'

/**
 * Pointing, clicking, and dragging over a heavy PDF stay quick: a printed brochure of menus,
 * nutrition labels, vector maps, and photo grids opens as about 14,000 layers of texts, paths,
 * clips, and images. The budgets leave room for a loaded CI machine drawing through a software
 * GPU; each was measured several times above what the editor takes there, and below what it
 * took before the fixes they guard.
 */
const FIXTURE_PATH = '/tests/fixtures/pdf/heavy-brochure.pdf'

// Issue markers would cover the page; this measures the layers under them.
test.use({
  storageState: {
    cookies: [],
    origins: [
      {
        origin: `http://localhost:${process.env.LAWHA_TEST_PORT ?? '1420'}`,
        localStorage: [
          {
            name: 'lawha:preferences:v1',
            value: JSON.stringify({
              version: 1,
              onboarding: { aiSetup: 'done' },
              designCheck: { showOnCanvas: false }
            })
          }
        ]
      }
    ]
  }
})

/** The brochure printed by this browser, as Chromium prints any page to PDF. */
async function printBrochure(page: Page): Promise<Buffer> {
  const printer = await page.context().newPage()
  try {
    const url = new URL('/__heavy-brochure.html', page.url()).href
    await printer.route(url, (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: heavyBrochureHTML('/tests/fixtures/pdf/generators/photo.png')
      })
    )
    await printer.goto(url)
    await printer.evaluate(() => document.fonts.ready)
    return await printer.pdf({ preferCSSPageSize: true, printBackground: true })
  } finally {
    await printer.close()
  }
}

/** Where the first page of the brochure lies on screen. */
async function firstPageBox(page: Page) {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const first = store.graph.getChildren(store.state.currentPageId)[0]
    store.select([first.id])
    store.zoomToSelection()
    store.clearSelection()
    const bounds = store.graph.getAbsoluteBounds(first.id)
    const { zoom, panX, panY } = store.state
    return {
      x: bounds.x * zoom + panX,
      y: bounds.y * zoom + panY,
      width: bounds.width * zoom,
      height: bounds.height * zoom,
      layers: [...store.graph.getAllNodes()].length
    }
  })
}

test('a heavy PDF answers pointing, clicking, and dragging quickly', async ({ page }) => {
  test.setTimeout(240_000)
  await page.goto('/?test&no-rulers')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  const pdf = await printBrochure(page)
  await page.route(`**${FIXTURE_PATH}`, (route) =>
    route.fulfill({ contentType: 'application/pdf', body: pdf })
  )
  await page.evaluate((path) => window.lawha?.openFile?.(path), FIXTURE_PATH)
  await canvas.waitForInit()

  const box = await firstPageBox(page)
  expect(box.layers).toBeGreaterThan(10_000)
  await canvas.waitForRender()
  const area = await canvas.canvas.boundingBox()
  if (!area) throw new Error('Canvas bounds unavailable')
  const at = (fx: number, fy: number) => ({
    x: area.x + box.x + box.width * fx,
    y: area.y + box.y + box.height * fy
  })

  const hover = await measureInputLatency(page, async () => {
    const from = at(0.05, 0.1)
    const to = at(0.95, 0.9)
    await page.mouse.move(from.x, from.y)
    await page.mouse.move(to.x, to.y, { steps: 40 })
  })
  expect(hover.p95).toBeLessThan(400)

  const clicks = await measureInputLatency(page, async () => {
    for (const [fx, fy] of [
      [0.2, 0.12],
      [0.7, 0.32],
      [0.3, 0.52]
    ]) {
      const point = at(fx, fy)
      await page.keyboard.down('Control')
      await page.mouse.click(point.x, point.y)
      await page.keyboard.up('Control')
      await canvas.waitForRender()
    }
  })
  expect(clicks.p95).toBeLessThan(2_000)
  expect(clicks.longestTaskMs).toBeLessThan(2_000)

  // A card's outline, a shape larger than its handles.
  const grip = at(0.3, 0.5)
  await page.keyboard.down('Control')
  await page.mouse.click(grip.x, grip.y)
  await page.keyboard.up('Control')
  // A press right after the click would make a double click.
  await page.waitForTimeout(600)
  const framesBefore = await moveFramesDrawnFromRecordedPage(page)
  const drag = await measureInputLatency(page, async () => {
    const point = grip
    await page.mouse.move(point.x, point.y)
    await page.mouse.down()
    await page.mouse.move(point.x + 120, point.y + 60, { steps: 30 })
    await page.mouse.up()
  })
  // Drawing the whole page every frame took about 370 ms a frame here.
  expect(await moveFramesDrawnFromRecordedPage(page)).toBeGreaterThan(framesBefore + 10)
  expect(drag.p50).toBeLessThan(250)
})
