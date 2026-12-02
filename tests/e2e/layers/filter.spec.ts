import { expect, test, type Page } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'

/**
 * A page with a card whose title mixes Inter and Cairo, an Arabic text in Cairo, a body in
 * Inter, and two rectangles, so a font and a type narrow it to different layers.
 */
async function buildDocument(page: Page) {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const pageId = store.state.currentPageId
    const card = store.graph.createNode('FRAME', pageId, { name: 'Card', width: 300, height: 200 })
    const title = store.graph.createNode('TEXT', card.id, {
      name: 'Title',
      text: 'Hello عالم',
      fontFamily: 'Inter',
      styleRuns: [{ start: 6, length: 4, style: { fontFamily: 'Cairo', fontWeight: 700 } }]
    })
    const arabic = store.graph.createNode('TEXT', card.id, {
      name: 'عنوان عربي',
      text: 'مرحبا',
      fontFamily: 'Cairo'
    })
    store.graph.createNode('TEXT', card.id, { name: 'Body', text: 'Body', fontFamily: 'Inter' })
    store.graph.createNode('RECTANGLE', card.id, { name: 'Background' })
    store.graph.createNode('RECTANGLE', pageId, { name: 'Loose rectangle' })
    store.clearSelection()
    store.requestRender()
    return { card: card.id, title: title.id, arabic: arabic.id }
  })
}

function selectedIds(page: Page) {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return [...store.state.selectedIds].toSorted()
  })
}

test('filters layers by font and type, selects all matches, and clears', async ({ page }) => {
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  canvas.errors.length = 0
  await canvas.clearCanvas()
  const ids = await buildDocument(page)
  await canvas.waitForRender()

  const panel = page.getByTestId('layers-panel')
  const rows = panel.locator('[data-node-id]')
  await expect(rows.filter({ hasText: 'Loose rectangle' })).toBeVisible()

  await panel.getByRole('button', { name: 'Filter layers' }).click()
  const popover = page.getByTestId('layers-filter-popover')
  await expect(popover).toBeVisible()
  // Cairo is used by the mixed title (one run) and the Arabic text.
  const cairo = popover.locator('[data-slot="font"][data-family="Cairo"]')
  await expect(cairo).toContainText('2')
  await cairo.getByRole('checkbox', { name: 'Cairo', exact: true }).click()
  await popover.locator('[data-kind="text"]').getByRole('checkbox').click()
  await page.keyboard.press('Escape')
  await expect(popover).toBeHidden()

  const count = panel.locator('[data-slot="match-count"]')
  await expect(count).toHaveAttribute('data-count', '2')
  await expect(rows.filter({ hasText: 'Loose rectangle' })).toHaveCount(0)
  await expect(rows.filter({ hasText: 'Body' })).toHaveCount(0)
  // The card that holds the matches stays, dimmed, to place them.
  await expect(panel.locator(`[data-node-id="${ids.card}"] [data-filter-context]`)).toHaveCount(1)
  await expect(panel.locator('[data-slot="layers-filter-chips"] [data-slot="chip"]')).toHaveCount(2)

  await panel.getByRole('button', { name: 'Select all matches' }).click()
  expect(await selectedIds(page)).toEqual([ids.title, ids.arabic].toSorted())

  // The search box narrows further, in Arabic without its diacritics too.
  const search = panel.getByRole('searchbox', { name: 'Search layers' })
  await search.fill('عنوان')
  await expect(count).toHaveAttribute('data-count', '1')
  await search.press('Enter')
  expect(await selectedIds(page)).toEqual([ids.arabic])

  await panel.getByRole('button', { name: 'Flat list' }).click()
  await expect(panel.locator(`[data-node-id="${ids.card}"]`)).toHaveCount(0)
  await expect(rows).toHaveCount(1)

  await panel.getByRole('button', { name: 'Clear all' }).click()
  await expect(search).toHaveValue('')
  await expect(panel.locator('[data-slot="layers-filter-chips"]')).toHaveCount(0)
  await expect(rows.filter({ hasText: 'Loose rectangle' })).toBeVisible()
  await expect(rows.filter({ hasText: 'Body' })).toBeVisible()
  canvas.assertNoErrors()
})

test('Enter steps through matches, Down enters the tree, and the filter outlives a page switch', async ({
  page
}) => {
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  canvas.errors.length = 0
  await canvas.clearCanvas()
  const ids = await buildDocument(page)
  await canvas.waitForRender()

  const panel = page.getByTestId('layers-panel')
  const search = panel.getByRole('searchbox', { name: 'Search layers' })
  await search.fill('t')
  await expect(panel.locator('[data-slot="match-count"]')).not.toHaveAttribute('data-count', '0')
  await search.press('Enter')
  const first = await selectedIds(page)
  await search.press('Enter')
  const second = await selectedIds(page)
  expect(first).toHaveLength(1)
  expect(second).not.toEqual(first)
  await search.press('Shift+Enter')
  expect(await selectedIds(page)).toEqual(first)

  // Down arrow moves into the tree, where the arrow keys walk the rows.
  await search.press('ArrowDown')
  await expect(panel.locator('[role="treeitem"]').first()).toBeFocused()

  // An edit that makes a layer match shows it without touching the filter.
  await page.evaluate((id) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    store.renameNode(id, 'Card title holder')
  }, ids.card)
  await expect(panel.locator(`[data-node-id="${ids.card}"] [data-filter-context]`)).toHaveCount(0)
  await expect(search).toHaveValue('t')

  // Another page has its own matches; coming back shows this page's again.
  const back = await page.evaluate(async () => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const home = store.state.currentPageId
    const other = store.graph.addPage('Other')
    await store.switchPage(other.id)
    return home
  })
  await expect(search).toHaveValue('t')
  await expect(panel.locator('[data-slot="match-count"]')).toHaveAttribute('data-count', '0')
  await page.evaluate(async (home) => {
    await window.lawha?.getStore?.()?.switchPage(home)
  }, back)
  await expect(panel.locator(`[data-node-id="${ids.title}"]`)).toBeVisible()
  canvas.assertNoErrors()
})
