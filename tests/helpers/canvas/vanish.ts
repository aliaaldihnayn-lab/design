import type { Page } from '@playwright/test'
import { fromUint8Array } from 'js-base64'

import type { SceneNode } from '@lawha/scene-graph'
import type { Vector } from '@lawha/scene-graph/primitives'

import { applyFixtureTransform } from '#tests/helpers/geometry'

/**
 * A "nothing vanishes" check: every visible layer that paints must show on the scene canvas where
 * the document puts it. Solid shapes are sampled at their centre for their own colour; text and
 * other ink is found as pixels that differ from the background around it.
 */

type LayerRecord = Pick<
  SceneNode,
  | 'id'
  | 'name'
  | 'type'
  | 'x'
  | 'y'
  | 'width'
  | 'height'
  | 'rotation'
  | 'flipX'
  | 'flipY'
  | 'visible'
  | 'opacity'
  | 'clipsContent'
  | 'childIds'
  | 'parentId'
> & { solid: { r: number; g: number; b: number } | null }

interface Probe {
  id: string
  name: string
  kind: 'solid' | 'ink'
  /** Screen points in CSS pixels relative to the scene canvas. */
  center: Vector
  /** For ink, the screen box to look in. */
  box: { minX: number; minY: number; maxX: number; maxY: number }
  color: { r: number; g: number; b: number } | null
}

export interface VanishedLayer {
  id: string
  name: string
  reason: string
}

/** Containers that cut their children to their box; sections, like groups, do not. */
const CLIPPING_TYPES = new Set(['FRAME', 'COMPONENT', 'INSTANCE'])

async function readLayers(page: Page): Promise<{
  layers: LayerRecord[]
  pageId: string
  view: { panX: number; panY: number; zoom: number }
}> {
  return page.evaluate(async () => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    const pageId = store.state.currentPageId
    /** The colour at the centre of an image, which a fill that covers its layer shows there. */
    const imageCentres = new Map<string, { r: number; g: number; b: number } | null>()
    const imageCentre = async (hash: string) => {
      if (imageCentres.has(hash)) return imageCentres.get(hash) ?? null
      const bytes = store.graph.images.get(hash)
      let centre: { r: number; g: number; b: number } | null = null
      if (bytes) {
        const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
        const context = canvas.getContext('2d')
        context?.drawImage(bitmap, 0, 0)
        const data = context?.getImageData(
          Math.floor(bitmap.width / 2),
          Math.floor(bitmap.height / 2),
          1,
          1
        ).data
        if (data && data[3] === 255)
          centre = { r: data[0] / 255, g: data[1] / 255, b: data[2] / 255 }
      }
      imageCentres.set(hash, centre)
      return centre
    }
    const layers: LayerRecord[] = []
    const pending = [...(store.graph.getNode(pageId)?.childIds ?? [])].reverse()
    for (let id = pending.pop(); id; id = pending.pop()) {
      const node = store.graph.getNode(id)
      if (!node) continue
      // The top fill is what shows at the centre: a solid colour, or an image's centre.
      const fill = node.fills.findLast((paint) => paint.visible)
      let solid: { r: number; g: number; b: number } | null = null
      if (fill?.type === 'SOLID' && fill.opacity === 1 && fill.color.a === 1)
        solid = { r: fill.color.r, g: fill.color.g, b: fill.color.b }
      else if (fill?.type === 'IMAGE' && fill.opacity === 1 && fill.imageHash)
        solid = await imageCentre(fill.imageHash)
      layers.push({
        id: node.id,
        name: node.name,
        type: node.type,
        x: node.x,
        y: node.y,
        width: node.width,
        height: node.height,
        rotation: node.rotation,
        flipX: node.flipX,
        flipY: node.flipY,
        visible: node.visible,
        opacity: node.opacity,
        clipsContent: node.clipsContent,
        childIds: [...node.childIds],
        parentId: node.parentId,
        solid
      })
      pending.push(...[...node.childIds].reverse())
    }
    return {
      layers,
      pageId,
      view: { panX: store.state.panX, panY: store.state.panY, zoom: store.state.zoom }
    }
  })
}

/** Maps a point in `layer`'s own space up to the page, through each ancestor in turn. */
function toPage(byId: Map<string, LayerRecord>, layer: LayerRecord, point: Vector): Vector {
  let current: LayerRecord | undefined = layer
  let at = point
  while (current) {
    at = applyFixtureTransform(current, at)
    current = current.parentId ? byId.get(current.parentId) : undefined
  }
  return at
}

function corners(layer: LayerRecord): Vector[] {
  return [
    { x: 0, y: 0 },
    { x: layer.width, y: 0 },
    { x: layer.width, y: layer.height },
    { x: 0, y: layer.height }
  ]
}

function boxOf(points: Vector[]) {
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y))
  }
}

function contains(box: ReturnType<typeof boxOf>, point: Vector, inset = 0) {
  return (
    point.x >= box.minX + inset &&
    point.x <= box.maxX - inset &&
    point.y >= box.minY + inset &&
    point.y <= box.maxY - inset
  )
}

/** The page box around a layer's corners. */
function pageBoxOf(byId: Map<string, LayerRecord>, layer: LayerRecord) {
  return boxOf(corners(layer).map((corner) => toPage(byId, layer, corner)))
}

/** Whether a layer drawn after `index` paints over `at`, other than an ancestor of `layer`. */
function coveredLater(
  byId: Map<string, LayerRecord>,
  layers: LayerRecord[],
  index: number,
  layer: LayerRecord,
  at: Vector
) {
  return layers
    .slice(index + 1)
    .some(
      (later) =>
        later.visible &&
        !isAncestor(byId, later, layer) &&
        (later.solid !== null || later.type === 'TEXT') &&
        contains(pageBoxOf(byId, later), at)
    )
}

/** Whether every ancestor shows the point: visible, opaque enough, and not clipping it away. */
function shownThroughAncestors(
  byId: Map<string, LayerRecord>,
  layer: LayerRecord,
  at: Vector,
  unclipped: boolean
) {
  let parent = layer.parentId ? byId.get(layer.parentId) : undefined
  while (parent) {
    if (!parent.visible || parent.opacity < 1) return false
    if (!unclipped && CLIPPING_TYPES.has(parent.type) && parent.clipsContent) {
      if (!contains(pageBoxOf(byId, parent), at)) return false
    }
    parent = parent.parentId ? byId.get(parent.parentId) : undefined
  }
  return true
}

/** The probes for every visible painting leaf that nothing drawn later covers. */
function probesFor(
  layers: LayerRecord[],
  view: { panX: number; panY: number; zoom: number },
  only?: ReadonlySet<string>,
  dragged?: ReadonlySet<string>
): Probe[] {
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  const toScreen = (p: Vector) => ({
    x: p.x * view.zoom + view.panX,
    y: p.y * view.zoom + view.panY
  })
  const probes: Probe[] = []
  for (const [index, layer] of layers.entries()) {
    if (only && !only.has(layer.id)) continue
    if (!layer.visible || layer.opacity < 1 || layer.childIds.length > 0) continue
    const isText = layer.type === 'TEXT'
    if (!isText && !layer.solid) continue
    const center = toPage(byId, layer, { x: layer.width / 2, y: layer.height / 2 })
    const isDragged = dragged?.has(layer.id) ?? false
    if (!shownThroughAncestors(byId, layer, center, isDragged)) continue
    const pageBox = pageBoxOf(byId, layer)
    // Covered by a later layer's box: what shows there is not this layer's to check.
    // A dragged layer draws over everything until it is dropped.
    const covered = !isDragged && coveredLater(byId, layers, index, layer, center)
    if (covered) continue
    const screenBox = boxOf([
      toScreen({ x: pageBox.minX, y: pageBox.minY }),
      toScreen({ x: pageBox.maxX, y: pageBox.maxY })
    ])
    // A hairline shape is anti-aliased into its background; its centre proves nothing.
    if (!isText && Math.min(screenBox.maxX - screenBox.minX, screenBox.maxY - screenBox.minY) < 4)
      continue
    probes.push({
      id: layer.id,
      name: layer.name,
      kind: isText ? 'ink' : 'solid',
      center: toScreen(center),
      box: screenBox,
      color: layer.solid
    })
  }
  return probes
}

function isAncestor(byId: Map<string, LayerRecord>, maybe: LayerRecord, layer: LayerRecord) {
  let parent = layer.parentId ? byId.get(layer.parentId) : undefined
  while (parent) {
    if (parent.id === maybe.id) return true
    parent = parent.parentId ? byId.get(parent.parentId) : undefined
  }
  return false
}

/** Samples a screenshot of the scene canvas for each probe, in the page, and names the misses. */
async function checkProbes(page: Page, png: Buffer, probes: Probe[]): Promise<VanishedLayer[]> {
  return page.evaluate(
    async ({ data, probes }) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true })
      if (!context) throw new Error('2D canvas unavailable')
      context.drawImage(image, 0, 0)
      const scene = document.querySelector('[data-test-id="scene-canvas-element"]')
      const cssWidth = scene?.getBoundingClientRect().width ?? image.naturalWidth
      const scale = image.naturalWidth / cssWidth
      const at = (x: number, y: number) =>
        Array.from(context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data)
      const misses: Array<{ id: string; name: string; reason: string }> = []
      for (const probe of probes) {
        const inside =
          probe.center.x >= 0 &&
          probe.center.y >= 0 &&
          probe.center.x < cssWidth &&
          probe.center.y * scale < image.naturalHeight
        if (!inside) continue
        if (probe.kind === 'solid' && probe.color) {
          const [r, g, b] = at(probe.center.x, probe.center.y)
          const expected = [probe.color.r, probe.color.g, probe.color.b].map((c) => c * 255)
          const off = Math.max(
            Math.abs(r - expected[0]),
            Math.abs(g - expected[1]),
            Math.abs(b - expected[2])
          )
          if (off > 48) misses.push({ ...probe, reason: `centre is ${[r, g, b].join(', ')}` })
          continue
        }
        // Ink: some pixels in the box differ clearly from the box's own background.
        const x0 = Math.max(0, Math.floor(probe.box.minX * scale))
        const y0 = Math.max(0, Math.floor(probe.box.minY * scale))
        const x1 = Math.min(canvas.width, Math.ceil(probe.box.maxX * scale))
        const y1 = Math.min(canvas.height, Math.ceil(probe.box.maxY * scale))
        if (x1 <= x0 || y1 <= y0) continue
        const pixels = context.getImageData(x0, y0, x1 - x0, y1 - y0).data
        const counts = new Map<number, number>()
        for (let i = 0; i < pixels.length; i += 4) {
          const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        const [background] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]
        const bg = [(background >> 16) & 255, (background >> 8) & 255, background & 255]
        let ink = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const off = Math.max(
            Math.abs(pixels[i] - bg[0]),
            Math.abs(pixels[i + 1] - bg[1]),
            Math.abs(pixels[i + 2] - bg[2])
          )
          if (off > 64) ink++
        }
        if (ink < 6) misses.push({ ...probe, reason: `${ink} ink pixels in its box` })
      }
      return misses.map(({ id, name, reason }) => ({ id, name, reason }))
    },
    { data: fromUint8Array(new Uint8Array(png)), probes }
  )
}

/**
 * A screenshot of the scene canvas as the user sees it now, without the editing chrome the
 * overlay canvas over it draws (selection, measurements, guides).
 */
export async function sceneScreenshot(page: Page): Promise<Buffer> {
  const overlay = page.getByTestId('canvas-element')
  await overlay.evaluate((element) => {
    element.style.visibility = 'hidden'
  })
  try {
    return await page.getByTestId('scene-canvas-element').screenshot()
  } finally {
    await overlay.evaluate((element) => {
      element.style.visibility = ''
    })
  }
}

/**
 * The layers that should paint but do not show on the scene canvas as it is now. Pass `only` to
 * check some layers, such as the ones just moved, and `dragged` for layers a drag holds, which
 * show over everything, cut by no frame, until they are dropped.
 */
export async function findVanishedLayers(
  page: Page,
  only?: Iterable<string>,
  options: { dragged?: Iterable<string> } = {}
): Promise<VanishedLayer[]> {
  const { layers, view } = await readLayers(page)
  const probes = probesFor(
    layers,
    view,
    only ? new Set(only) : undefined,
    options.dragged ? new Set(options.dragged) : undefined
  )
  return checkProbes(page, await sceneScreenshot(page), probes)
}

/** Drops every cached picture and tile and draws the scene again from the document. */
export async function forceFullRedraw(page: Page): Promise<void> {
  await page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    for (const renderer of store.canvasRenderers) renderer.invalidateAllPictures()
    store.requestRender()
  })
}

/**
 * How many scene pixels change when everything is drawn again from scratch: a stale tile or
 * picture that left a layer out, or kept it where it was, shows up here.
 */
export async function pixelsChangedByFullRedraw(page: Page): Promise<number> {
  const before = await sceneScreenshot(page)
  await forceFullRedraw(page)
  await page.evaluate(() => new Promise(requestAnimationFrame))
  await page.waitForFunction(() => {
    const renderer = window.lawha
      ?.getStore?.()
      .canvasRenderers.find((candidate) => candidate.tracksSceneSettlement)
    return renderer ? !renderer.tiledScenePending : true
  })
  const after = await sceneScreenshot(page)
  return page.evaluate(
    async ({ before, after }) => {
      const read = async (data: string) => {
        const image = new Image()
        image.src = `data:image/png;base64,${data}`
        await image.decode()
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        const context = canvas.getContext('2d', { willReadFrequently: true })
        if (!context) throw new Error('2D canvas unavailable')
        context.drawImage(image, 0, 0)
        return context.getImageData(0, 0, canvas.width, canvas.height).data
      }
      const [a, b] = await Promise.all([read(before), read(after)])
      let changed = 0
      for (let i = 0; i < a.length; i += 4) {
        const off = Math.max(
          Math.abs(a[i] - b[i]),
          Math.abs(a[i + 1] - b[i + 1]),
          Math.abs(a[i + 2] - b[i + 2])
        )
        if (off > 48) changed++
      }
      return changed
    },
    { before: fromUint8Array(new Uint8Array(before)), after: fromUint8Array(new Uint8Array(after)) }
  )
}
