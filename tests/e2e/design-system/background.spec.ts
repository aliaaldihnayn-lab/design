import { expect, test, type Page } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'
import { watchMainThread } from '#tests/helpers/performance/main-thread'
import { openPropertiesTab } from '#tests/helpers/properties'

/** Cards with text, buttons, colours, spacing and radii, as a real screen set has. */
async function seedCards(page: Page, cards: number): Promise<string[]> {
  return page.evaluate((count) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const graph = store.graph
    const solid = (r: number, g: number, b: number) => [
      { type: 'SOLID' as const, color: { r, g, b, a: 1 }, opacity: 1, visible: true }
    ]
    const palette: [number, number, number][] = [
      [0.05, 0.62, 0.43],
      [0.07, 0.09, 0.15],
      [0.2, 0.4, 0.9],
      [0.9, 0.3, 0.2],
      [0.96, 0.97, 0.99]
    ]
    const ids: string[] = []
    for (let index = 0; index < count; index++) {
      const card = graph.createNode('FRAME', store.state.currentPageId, {
        name: `Card ${index}`,
        x: (index % 15) * 280,
        y: Math.floor(index / 15) * 300,
        width: 240,
        height: 260,
        layoutMode: 'VERTICAL',
        itemSpacing: [8, 12, 16][index % 3],
        paddingTop: 16,
        paddingLeft: 16,
        cornerRadius: [8, 12, 16][index % 3],
        fills: solid(...palette[index % palette.length])
      })
      ids.push(card.id)
      for (const size of [28, 16, 14, 12])
        graph.createNode('TEXT', card.id, {
          name: `Text ${size}`,
          text: `Hello ${index}`,
          fontFamily: 'Inter',
          fontSize: size,
          fills: solid(...palette[(index + size) % palette.length])
        })
      graph.createNode('FRAME', card.id, {
        name: 'Button',
        width: 200,
        height: 44,
        cornerRadius: 12,
        fills: solid(...palette[(index + 2) % palette.length])
      })
    }
    store.select([])
    return ids
  }, cards)
}

function readDocument(page: Page, cardId: string) {
  return page.evaluate((id) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const graph = store.graph
    return {
      variables: graph.variables.size,
      pages: graph.getPages().map((page) => page.name),
      name: graph.getNode(id)?.name ?? null,
      bound: Object.keys(graph.getNode(id)?.boundVariables ?? {}).length,
      undoDepth: store.undo.undoDepth
    }
  }, cardId)
}

const tasksButton = (page: Page) => page.getByTestId('tasks-indicator')
const taskItem = (page: Page) => page.getByTestId('task-item').first()

async function startBuild(page: Page, cards: number) {
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()
  await canvas.clearCanvas()
  const ids = await seedCards(page, cards)
  await openPropertiesTab(page, 'system')
  const before = await readDocument(page, ids[0])
  await page.getByTestId('design-system-build').click()
  await expect(tasksButton(page)).toHaveAttribute('data-running')
  return { ids, before }
}

test('the design system builds as a task while the person keeps working, and undoes in one step', async ({
  page
}) => {
  test.setTimeout(240_000)
  const { ids, before } = await startBuild(page, 300)

  const report = await watchMainThread(page, async () => {
    // The list shows the running task with its step and a progress bar that moves.
    await tasksButton(page).click()
    await expect(taskItem(page)).toHaveAttribute('data-status', 'running')
    await expect(taskItem(page).getByRole('progressbar')).toBeVisible()
    const fractions: number[] = []
    for (let sample = 0; sample < 5; sample++) {
      // Read without waiting: the bar goes once the task ends.
      const values = await taskItem(page)
        .getByRole('progressbar')
        .evaluateAll((bars) => bars.map((bar) => bar.getAttribute('aria-valuenow')))
      for (const value of values) if (value !== null) fractions.push(Number(value))
      await page.waitForTimeout(150)
    }
    await page.keyboard.press('Escape')
    expect(fractions.length).toBeGreaterThan(0)
    expect(fractions.toSorted((a, b) => a - b)).toEqual(fractions)

    // The person keeps working: types in the layers search, and renames a layer.
    const search = page.getByRole('searchbox', { name: 'Search layers' })
    await search.click()
    await search.pressSequentially('Card 1', { delay: 30 })
    await expect(search).toHaveValue('Card 1')
    await search.fill('')
    await page.evaluate(
      (id) => window.lawha?.getStore?.().renameNode(id, 'Renamed meanwhile'),
      ids[0]
    )

    await expect(tasksButton(page)).not.toHaveAttribute('data-running', { timeout: 180_000 })
  })

  // Interactions waited for the main thread no longer than a frame or two, and no task froze it
  // for long (before tasks, this build held it for one 37 s task).
  test.info().annotations.push({ type: 'main thread', description: JSON.stringify(report) })
  const delays = report.inputDelaysMs.toSorted((a, b) => a - b)
  const p75 = delays[Math.floor(delays.length * 0.75)] ?? 0
  expect(p75).toBeLessThanOrEqual(100)
  expect(report.longestTaskMs).toBeLessThan(1500)

  await tasksButton(page).click()
  await expect(taskItem(page)).toHaveAttribute('data-status', 'done')
  await page.keyboard.press('Escape')

  const built = await readDocument(page, ids[0])
  expect(built.variables).toBeGreaterThan(8)
  expect(built.pages).toEqual(expect.arrayContaining(['Design System', 'Interactive kit']))
  expect(built.bound).toBeGreaterThan(0)
  // The rename made during the build is kept, as its own step.
  expect(built.name).toBe('Renamed meanwhile')
  expect(built.undoDepth).toBe(before.undoDepth + 2)

  // One undo takes the whole build back and leaves the rename.
  await page.keyboard.press('ControlOrMeta+z')
  await expect
    .poll(() => readDocument(page, ids[0]))
    .toMatchObject({
      variables: 0,
      pages: before.pages,
      bound: 0,
      name: 'Renamed meanwhile'
    })
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => readDocument(page, ids[0])).toMatchObject({ name: 'Card 0' })
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect
    .poll(() => readDocument(page, ids[0]))
    .toMatchObject({
      variables: built.variables,
      name: 'Renamed meanwhile'
    })
})

test('cancelling the build takes back what it did and leaves no undo step', async ({ page }) => {
  test.setTimeout(180_000)
  const { ids, before } = await startBuild(page, 300)

  await tasksButton(page).click()
  await taskItem(page).getByTestId('task-cancel').click()
  await expect(taskItem(page)).toHaveAttribute('data-status', 'cancelled')
  await page.keyboard.press('Escape')

  await expect
    .poll(() => readDocument(page, ids[0]))
    .toMatchObject({
      variables: 0,
      pages: before.pages,
      bound: 0,
      undoDepth: before.undoDepth
    })
  await expect(page.getByTestId('design-system-build')).toBeEnabled()
})
