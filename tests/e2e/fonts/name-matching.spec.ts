import { expect, test, type Page } from '@playwright/test'

import { CanvasHelper } from '#tests/helpers/canvas'

// Online fonts off: the installed font alone must draw it, with nothing asked of a provider.
test.use({
  storageState: async ({ baseURL }, use) => {
    if (!baseURL) throw new Error('Browser test baseURL is required')
    await use({
      cookies: [],
      origins: [
        {
          origin: new URL(baseURL).origin,
          localStorage: [
            {
              name: 'lawha:preferences:v1',
              value: JSON.stringify({ version: 1, onboarding: { aiSetup: 'done' } })
            },
            { name: 'op-online-fonts-enabled', value: 'false' }
          ]
        }
      ]
    })
  }
})

/**
 * The owner's case: a document asks for "Helvetica Neue LT", and the machine has the font
 * installed as "HelveticaNeueLT". Bundled Inter's file stands in for the installed font's bytes,
 * which the browser's Local Font Access API hands out once this site may read local fonts.
 */
async function installHelveticaNeueLT(page: Page) {
  await page.addInitScript(() => {
    const face = (style: string, postscriptName: string) => ({
      family: 'HelveticaNeueLT',
      fullName: `HelveticaNeueLT ${style}`,
      postscriptName,
      style,
      blob: async () => (await fetch('/InterVariable.ttf')).blob()
    })
    Object.defineProperty(window, 'queryLocalFonts', {
      configurable: true,
      value: async () => [
        face('Regular', 'HelveticaNeueLT-Regular'),
        face('Bold', 'HelveticaNeueLT-Bold')
      ]
    })
    // Local font access was granted to this site before, so no prompt is needed.
    const query = navigator.permissions.query.bind(navigator.permissions)
    Object.defineProperty(navigator.permissions, 'query', {
      configurable: true,
      value: (descriptor: { name: string }) =>
        descriptor.name === 'local-fonts'
          ? Promise.resolve({ state: 'granted', onchange: null })
          : query(descriptor as PermissionDescriptor)
    })
  })
}

async function createText(page: Page, fontFamily: string, fontWeight = 400) {
  return page.evaluate(
    ({ fontFamily, fontWeight }) => {
      const store = window.lawha?.getStore?.()
      if (!store) throw new Error('Lawha store not initialized')
      const node = store.graph.createNode('TEXT', store.state.currentPageId, {
        name: 'Requested font',
        x: 120,
        y: 120,
        width: 360,
        height: 60,
        text: 'Helvetica Neue LT',
        fontFamily,
        fontWeight,
        fontSize: 32
      })
      store.select([node.id])
      store.requestRender()
      return node.id
    },
    { fontFamily, fontWeight }
  )
}

async function fontReadiness(page: Page, id: string) {
  return page.evaluate((nodeId) => {
    const store = window.lawha?.getStore?.()
    const node = store?.graph.getNode(nodeId)
    return node ? (store?.renderer?.nodeFontReadiness(node) ?? null) : null
  }, id)
}

test('a document asking for "Helvetica Neue LT" draws the installed "HelveticaNeueLT" without a warning', async ({
  page
}) => {
  await installHelveticaNeueLT(page)
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()

  const id = await createText(page, 'Helvetica Neue LT', 700)
  await expect.poll(() => fontReadiness(page, id), { timeout: 30_000 }).toBe('ready')

  // The document keeps the name it gave.
  const family = await page.evaluate((nodeId) => {
    const node = window.lawha?.getStore?.()?.graph.getNode(nodeId)
    return node?.type === 'TEXT' ? node.fontFamily : null
  }, id)
  expect(family).toBe('Helvetica Neue LT')

  const typography = page.getByTestId('typography')
  await expect(typography.getByTestId('font-picker-trigger')).toContainText('Helvetica Neue LT')
  // No missing-font warning: the status says which installed font drew it, and which face.
  const status = typography.getByTestId('typography-font-status')
  await expect(status).toHaveAttribute('data-font-issue', 'false')
  await expect(page.getByTestId('font-status-banner')).toHaveCount(0)
  await status.click()
  const face = page.getByTestId('typography-font-status-face')
  await expect(face).toContainText('Helvetica Neue LT Bold')
  await expect(face).toContainText('HelveticaNeueLT')
  canvas.assertNoErrors()
})

test('a missing font offers to replace it across the document', async ({ page }) => {
  await installHelveticaNeueLT(page)
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()

  const id = await createText(page, 'Lawha Unavailable Grotesk')
  const status = page.getByTestId('typography').getByTestId('typography-font-status')
  await expect(status).toHaveAttribute('data-font-issue', 'true', { timeout: 30_000 })
  await status.click()
  await page.getByRole('button', { name: 'Replace in document…' }).click()

  const dialog = page.getByTestId('missing-fonts-dialog')
  const row = dialog.getByTestId('missing-font').filter({ hasText: 'Lawha Unavailable Grotesk' })
  await expect(row).toBeVisible()
  await row.getByTestId('missing-font-suggestion').filter({ hasText: 'Inter' }).click()
  await row.getByTestId('missing-font-replace').click()

  await expect
    .poll(() =>
      page.evaluate((nodeId) => {
        const node = window.lawha?.getStore?.()?.graph.getNode(nodeId)
        return node?.type === 'TEXT' ? node.fontFamily : null
      }, id)
    )
    .toBe('Inter')
  await expect(row).toHaveCount(0)
})

test('the Missing fonts dialog lists missing fonts on every page, with their pages', async ({
  page
}) => {
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()

  await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const other = store.graph.addPage('Second page')
    store.graph.createNode('TEXT', other.id, {
      name: 'Elsewhere',
      text: 'On another page',
      fontFamily: 'Lawha Second Page Missing'
    })
  })
  await createText(page, 'Lawha First Page Missing')
  const status = page.getByTestId('typography').getByTestId('typography-font-status')
  await expect(status).toHaveAttribute('data-font-issue', 'true', { timeout: 30_000 })
  await status.click()
  await page.getByRole('button', { name: 'Replace in document…' }).click()

  const dialog = page.getByTestId('missing-fonts-dialog')
  const first = dialog.getByTestId('missing-font').filter({ hasText: 'Lawha First Page Missing' })
  const second = dialog.getByTestId('missing-font').filter({ hasText: 'Lawha Second Page Missing' })
  await expect(first.getByTestId('missing-font-pages')).toContainText('Page 1')
  await expect(second.getByTestId('missing-font-pages')).toContainText('Second page')
})

test('the canvas draws a commercial family no free source has with its stand-in, unasked', async ({
  page
}) => {
  await page.goto('/?test')
  const canvas = new CanvasHelper(page)
  await canvas.waitForInit()

  const id = await createText(page, 'Helvetica Neue LT Std')
  // Online fonts are off, so its open twin cannot be fetched: bundled Inter stands in.
  await expect.poll(() => fontReadiness(page, id), { timeout: 30_000 }).toBe('ready')
  const status = page.getByTestId('typography').getByTestId('typography-font-status')
  await expect(status).toHaveAttribute('data-font-issue', 'true')
  await status.click()
  await expect(page.getByTestId('typography-font-status-face')).toContainText('Inter')
  canvas.assertNoErrors()
})
