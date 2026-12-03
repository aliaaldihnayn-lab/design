import type { Page } from '@playwright/test'

import type { Vector } from '@lawha/scene-graph/primitives'

/** A layer to build, nested by `children`; `parent` names a layer built before it. */
export interface LayerSpec {
  key: string
  type: 'FRAME' | 'RECTANGLE' | 'ELLIPSE' | 'TEXT' | 'GROUP' | 'SECTION'
  x: number
  y: number
  width: number
  height: number
  parent?: string
  color?: { r: number; g: number; b: number }
  clipsContent?: boolean
  rotation?: number
  layoutMode?: 'HORIZONTAL' | 'VERTICAL'
  text?: string
  fontFamily?: string
}

/**
 * Builds layers through the editor at zoom 1 with the page at the canvas origin, and returns
 * their ids by key. Groups are built empty and take the layers that name them as parent.
 */
export async function buildLayers(page: Page, specs: LayerSpec[]): Promise<Record<string, string>> {
  const built = await page.evaluate((specs) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    store.state.zoom = 1
    store.state.panX = 0
    store.state.panY = 0
    const ids: Record<string, string> = {}
    const groups: Array<{ key: string; parent?: string; children: string[] }> = []
    for (const spec of specs) {
      const parentId = spec.parent ? ids[spec.parent] : undefined
      if (spec.type === 'GROUP') {
        groups.push({ key: spec.key, parent: spec.parent, children: [] })
        ids[spec.key] = ''
        continue
      }
      const groupParent = groups.find((group) => group.key === spec.parent)
      const id = store.createShape(
        spec.type,
        spec.x,
        spec.y,
        spec.width,
        spec.height,
        groupParent ? (groupParent.parent ? ids[groupParent.parent] : undefined) : parentId
      )
      ids[spec.key] = id
      groupParent?.children.push(id)
      const changes: Record<string, unknown> = {}
      if (spec.color) {
        changes.fills = [
          { type: 'SOLID' as const, color: { ...spec.color, a: 1 }, opacity: 1, visible: true }
        ]
      }
      if (spec.type === 'FRAME') changes.clipsContent = spec.clipsContent ?? true
      // A box of its own size, as imported files keep text: it never resizes to its content.
      if (spec.type === 'TEXT')
        Object.assign(changes, { text: spec.text ?? 'Text', fontSize: 18, textAutoResize: 'NONE' })
      if (spec.fontFamily) changes.fontFamily = spec.fontFamily
      if (spec.rotation) changes.rotation = spec.rotation
      if (spec.layoutMode) {
        Object.assign(changes, {
          layoutMode: spec.layoutMode,
          itemSpacing: 10,
          paddingLeft: 10,
          paddingTop: 10
        })
      }
      store.graph.updateNode(id, changes)
    }
    for (const spec of specs) {
      if (spec.layoutMode) store.runLayoutForNode(ids[spec.key])
    }
    store.clearSelection()
    store.requestRender()
    return { ids, groups }
  }, specs)
  // Grouped as a user groups, through the shortcut.
  for (const group of built.groups) {
    await page.evaluate((children) => window.lawha?.getStore?.().select(children), group.children)
    await page.keyboard.press('ControlOrMeta+g')
    built.ids[group.key] = await page.evaluate(() => {
      const [id] = window.lawha?.getStore?.().state.selectedIds ?? []
      if (!id) throw new Error('No group was made')
      return id
    })
  }
  await page.evaluate(() => window.lawha?.getStore?.().clearSelection())
  return built.ids
}

/** Where a page point is on screen, for the mouse. */
export async function pageToScreen(page: Page, point: Vector): Promise<Vector> {
  const box = await page.getByTestId('scene-canvas-element').boundingBox()
  if (!box) throw new Error('Scene canvas has no box')
  const view = await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return { panX: store.state.panX, panY: store.state.panY, zoom: store.state.zoom }
  })
  return {
    x: box.x + point.x * view.zoom + view.panX,
    y: box.y + point.y * view.zoom + view.panY
  }
}

/**
 * Presses at `from` and moves to `to` in page coordinates, holding the button; `during` runs
 * with the drag still held, and the button is released after it.
 */
export async function dragOnPage(
  page: Page,
  from: Vector,
  to: Vector,
  options: { alt?: boolean; steps?: number; during?: () => Promise<void> } = {}
): Promise<void> {
  const start = await pageToScreen(page, from)
  const end = await pageToScreen(page, to)
  if (options.alt) await page.keyboard.down('Alt')
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: options.steps ?? 12 })
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await options.during?.()
  await page.mouse.up()
  if (options.alt) await page.keyboard.up('Alt')
  await page.evaluate(() => new Promise(requestAnimationFrame))
}

/** The parent of each layer, by id. */
export async function parentsOf(page: Page, ids: string[]): Promise<Array<string | null>> {
  return page.evaluate((ids) => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return ids.map((id) => store.graph.getNode(id)?.parentId ?? null)
  }, ids)
}

export async function currentPageId(page: Page): Promise<string> {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    return store.state.currentPageId
  })
}
