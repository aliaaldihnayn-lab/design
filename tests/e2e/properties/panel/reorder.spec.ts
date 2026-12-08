import { expect, test, type Page } from '@playwright/test'

import type { Vector } from '@lawha/scene-graph/primitives'

import { CanvasHelper } from '#tests/helpers/canvas'

const SHOTS = process.env.LAWHA_UI_SHOTS

async function open(page: Page, locale?: 'ar') {
  await page.goto('/?test')
  await new CanvasHelper(page).waitForInit()
  if (!locale) return
  await page.getByTestId('app-settings-trigger').click()
  await page.getByTestId('settings-language').click()
  await page.getByRole('option', { name: 'العربية' }).click()
  await page.keyboard.press('Escape')
}

async function selectRectangle(page: Page) {
  await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const id = store.createShape('RECTANGLE', 120, 120, 160, 100)
    store.select([id])
  })
}

function design(page: Page) {
  return page.getByTestId('properties-content-design')
}

/** The Design tab's sections from top to bottom, as they are drawn. */
async function drawnSections(page: Page): Promise<string[]> {
  const sections = design(page).locator('[data-panel-section]')
  await expect(sections.locator('[data-slot=header]').first()).toBeVisible()
  return sections.evaluateAll((elements) =>
    elements
      .map((element) => ({
        id: element.getAttribute('data-panel-section') ?? '',
        top: element.getBoundingClientRect().top,
        height: element.getBoundingClientRect().height
      }))
      .filter((entry) => entry.id !== 'header' && entry.height > 0)
      .toSorted((a, b) => a.top - b.top)
      .map((entry) => entry.id)
  )
}

/** The tabs the right panel's row shows, left to right in reading order. */
async function rowTabs(page: Page): Promise<string[]> {
  return page
    .getByTestId('properties-panel')
    .getByRole('tablist')
    .first()
    .getByRole('tab')
    .evaluateAll((tabs) =>
      tabs.flatMap((tab) => tab.getAttribute('data-test-id')?.replace('properties-tab-', '') ?? [])
    )
}

/** Drags by the grip at `from` to the top edge of `to`, holding the button until `drop` is called. */
async function dragGripTo(page: Page, grip: Vector, to: { x: number; y: number; width: number }) {
  await page.mouse.move(grip.x, grip.y)
  await page.mouse.down()
  // A small move starts the drag; the browser reports where it is on the moves after that.
  await page.mouse.move(grip.x + 4, grip.y - 12, { steps: 4 })
  // Over the section's header, beside its title, rather than a field that takes dropped text.
  const x = to.x + Math.min(60, to.width / 3)
  await page.mouse.move(x, to.y + 6, { steps: 8 })
  for (const nudge of [1, 2]) {
    await page.waitForTimeout(150)
    await page.mouse.move(x, to.y + 6 + nudge)
  }
}

function section(page: Page, id: string) {
  return design(page).locator(`[data-panel-section="${id}"]`)
}

test.describe('reordering panels', () => {
  test.beforeEach(async ({ page }) => {
    await open(page)
    await selectRectangle(page)
  })

  test('dragging a section to the top keeps it there after a reload', async ({ page }) => {
    const before = await drawnSections(page)
    expect(before).toContain('fill')
    const first = before[0]
    expect(first).not.toBe('fill')

    await section(page, 'fill').hover()
    const handle = section(page, 'fill').locator('[data-slot=section-drag-handle]')
    await expect(handle).toBeVisible()
    const target = section(page, first)
    const box = await target.boundingBox()
    if (!box) throw new Error('No first section')
    const from = await handle.boundingBox()
    if (!from) throw new Error('No handle')
    await dragGripTo(page, { x: from.x + from.width / 2, y: from.y + from.height / 2 }, box)
    await expect(target).toHaveAttribute('data-drop', 'before')
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/reorder-drag-en.png` })
    await page.mouse.up()

    await expect
      .poll(() => drawnSections(page))
      .toEqual(['fill', ...before.filter((id) => id !== 'fill')])

    await page.reload()
    await new CanvasHelper(page).waitForInit()
    await selectRectangle(page)
    expect((await drawnSections(page))[0]).toBe('fill')
  })

  test('Alt+arrow keys move a section and a tab, and Reset order restores both', async ({
    page
  }) => {
    const before = await drawnSections(page)
    const effectsAt = before.indexOf('effects')
    const handle = section(page, 'effects').locator('[data-slot=section-drag-handle]')
    await handle.focus()
    await page.keyboard.press('Alt+ArrowUp')
    const moved = await drawnSections(page)
    expect(moved.indexOf('effects')).toBe(effectsAt - 1)
    await expect(handle).toBeFocused()
    await expect(
      page.getByTestId('properties-content-design').locator('[aria-live]')
    ).toContainText(/\d/)

    const tabs = await rowTabs(page)
    await page.getByTestId('properties-tab-design').focus()
    await page.keyboard.press('Alt+ArrowRight')
    // Design swaps places with the tab after it.
    await expect
      .poll(() => rowTabs(page).then((row) => row.slice(0, 2)))
      .toEqual([tabs[1], 'design'])

    await page.getByTestId('properties-tab-design').click({ button: 'right' })
    await page.getByRole('menuitem', { name: 'Reset panel order' }).click()
    await expect.poll(() => drawnSections(page)).toEqual(before)
    // Which tabs fit beside the active one may differ; their order is the default again.
    const after = await rowTabs(page)
    expect(after.filter((id) => tabs.includes(id))).toEqual(tabs)
  })

  test('the sidebar tabs follow a custom order', async ({ page }) => {
    const tabs = page.locator('[data-sidebar-tab]')
    const order = () =>
      tabs.evaluateAll((items) => items.map((item) => item.getAttribute('data-sidebar-tab')))
    expect(await order()).toEqual(['file', 'assets', 'publication'])
    await page.getByTestId('left-panel-publication-tab').locator('..').focus()
    await page.keyboard.press('Alt+ArrowLeft')
    expect(await order()).toEqual(['file', 'publication', 'assets'])

    const layersHandle = page
      .locator('[data-file-section="layers"]')
      .locator('[data-slot=section-drag-handle]')
    await layersHandle.focus()
    await page.keyboard.press('ArrowUp')
    const fileOrder = await page
      .locator('[data-file-section]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-file-section')))
    expect(fileOrder).toEqual(['layers', 'pages'])
  })
})

test('sections reorder from the start edge in Arabic', async ({ page }) => {
  await open(page, 'ar')
  await selectRectangle(page)
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  const fill = section(page, 'fill')
  await fill.hover()
  const handle = fill.locator('[data-slot=section-drag-handle]')
  const [handleBox, fillBox] = await Promise.all([handle.boundingBox(), fill.boundingBox()])
  if (!handleBox || !fillBox) throw new Error('No layout')
  // The grip sits at the right, where an Arabic row starts.
  expect(handleBox.x).toBeGreaterThan(fillBox.x + fillBox.width / 2)

  const before = await drawnSections(page)
  const target = section(page, before[0])
  const box = await target.boundingBox()
  if (!box) throw new Error('No first section')
  await dragGripTo(
    page,
    { x: handleBox.x + handleBox.width / 2, y: handleBox.y + handleBox.height / 2 },
    box
  )
  await expect(target).toHaveAttribute('data-drop', 'before')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/reorder-drag-ar.png` })
  await page.mouse.up()
  expect((await drawnSections(page))[0]).toBe('fill')

  // In Arabic, Alt+← moves a tab later, toward the row's end on the left.
  const tabs = await rowTabs(page)
  await page.getByTestId('properties-tab-design').focus()
  await page.keyboard.press('Alt+ArrowLeft')
  await expect.poll(() => rowTabs(page).then((row) => row.slice(0, 2))).toEqual([tabs[1], 'design'])
})
