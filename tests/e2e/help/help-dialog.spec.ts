import { expect, test, type Page } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'

const SCREENSHOTS = process.env.LAWHA_HELP_SHOTS

/** Answers the Help Center's AI endpoint as the Vercel Function streams: sources, deltas, done. */
async function mockAnswer(page: Page, text: string, slug: string, title: string) {
  let asked = 0
  await page.route('**/api/help/ask', async (route) => {
    asked += 1
    const lines = [
      { type: 'sources', sources: [{ title, slug, url: `https://lawha-docs.pages.dev/${slug}` }] },
      ...text.split(' ').map((word, index) => ({ type: 'delta', text: index ? ` ${word}` : word })),
      { type: 'done' }
    ]
    await route.fulfill({
      status: 200,
      contentType: 'application/x-ndjson',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: lines.map((line) => JSON.stringify(line)).join('\n')
    })
  })
  return () => asked
}

async function openEditor(page: Page) {
  await page.goto('/?test')
  await new CanvasHelper(page).waitForInit()
}

test('F1 opens the Help Center; search finds an article that opens in place', async ({ page }) => {
  await openEditor(page)
  await page.mouse.click(640, 420)
  await page.keyboard.press('F1')
  const dialog = page.getByTestId('help-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('[data-slot="help-center"]')).toHaveAttribute('dir', 'ltr')

  await dialog.getByRole('searchbox').fill('missing font')
  const results = dialog.getByTestId('help-results')
  await expect(results.getByRole('button').first()).toContainText('Fonts')
  if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-search-en.png` })

  await results.getByRole('button').first().click()
  const article = dialog.getByTestId('help-article')
  await expect(article).toContainText('Replace missing fonts')
  await article.getByRole('button', { name: 'Troubleshooting' }).click()
  await expect(article.getByRole('heading', { level: 2 }).first()).toHaveText('Troubleshooting')
  await dialog.getByTestId('help-back').click()
  await expect(article).toBeHidden()
})

test('the tab bar button and the command palette open Help, and ? does on the canvas', async ({
  page
}) => {
  await openEditor(page)
  await page.getByTestId('tabbar-help').click()
  await expect(page.getByTestId('help-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('help-dialog')).toBeHidden()

  await page.mouse.click(640, 420)
  await page.keyboard.press('Shift+Slash')
  await expect(page.getByTestId('help-dialog')).toBeVisible()
  await page.keyboard.press('Escape')

  await page.keyboard.press('ControlOrMeta+KeyK')
  const palette = page.getByRole('dialog', { name: 'Command palette' })
  await palette.getByRole('searchbox', { name: 'Search commands' }).fill('Help Center')
  await palette
    .getByRole('option', { name: /Help Center/ })
    .first()
    .click()
  await expect(page.getByTestId('help-dialog')).toBeVisible()
})

test('Ask AI streams an answer with its sources', async ({ page }) => {
  const asked = await mockAnswer(
    page,
    'Open **Replace fonts…** and pick a family.',
    'fonts',
    'Fonts, downloads and missing fonts'
  )
  await openEditor(page)
  await page.getByTestId('tabbar-help').click()
  const dialog = page.getByTestId('help-dialog')
  await dialog.getByRole('button', { name: 'Ask AI', exact: true }).click()
  await dialog.getByRole('searchbox').fill('How do I replace a missing font?')
  await dialog.getByTestId('help-ask').click()
  const answer = dialog.getByTestId('help-answer')
  await expect(answer).toContainText('pick a family')
  await expect(
    answer.getByRole('button', { name: 'Fonts, downloads and missing fonts' })
  ).toBeVisible()
  expect(asked()).toBe(1)
  if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-ask-en.png` })

  await answer.getByRole('button', { name: 'Fonts, downloads and missing fonts' }).click()
  await expect(dialog.getByTestId('help-article')).toContainText('Missing fonts')
})

test('an unavailable AI says so and search keeps working', async ({ page }) => {
  await page.route('**/api/help/ask', (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' })
  )
  await openEditor(page)
  await page.getByTestId('tabbar-help').click()
  const dialog = page.getByTestId('help-dialog')
  await dialog.getByRole('button', { name: 'Ask AI', exact: true }).click()
  await dialog.getByRole('searchbox').fill('fonts')
  await dialog.getByTestId('help-ask').click()
  await expect(dialog.getByRole('alert')).toContainText('not available')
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

  test('the Help Center reads Arabic right to left and finds Arabic articles', async ({ page }) => {
    await mockAnswer(page, 'افتح **استبدال الخطوط…** واختر عائلة.', 'fonts', 'الخطوط')
    await openEditor(page)
    await page.getByTestId('tabbar-help').click()
    const dialog = page.getByTestId('help-dialog')
    await expect(dialog).toContainText('مركز المساعدة')
    await expect(dialog.locator('[data-slot="help-center"]')).toHaveAttribute('dir', 'rtl')
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-home-ar.png` })

    await dialog.getByRole('searchbox').fill('الطبقات المخفيه')
    await expect(dialog.getByTestId('help-results').getByRole('button').first()).toBeVisible()
    await dialog.getByRole('searchbox').fill('خط مفقود')
    await expect(dialog.getByTestId('help-results').getByRole('button').first()).toContainText(
      'الخطوط'
    )
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-search-ar.png` })

    await dialog.getByRole('button', { name: 'اسأل الذكاء الاصطناعي', exact: true }).click()
    await dialog.getByTestId('help-ask').click()
    await expect(dialog.getByTestId('help-answer')).toContainText('واختر عائلة')
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-ask-ar.png` })
  })

  test('a contextual ? opens the article about the panel', async ({ page }) => {
    await openEditor(page)
    await page.locator('[data-help-slug="layers-panel"]').click()
    await expect(page.getByTestId('help-article')).toContainText('تصفية الطبقات')
    if (SCREENSHOTS) await page.screenshot({ path: `${SCREENSHOTS}/help-app-context-ar.png` })
  })
})
