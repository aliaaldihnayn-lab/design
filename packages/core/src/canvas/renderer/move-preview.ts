import type { Canvas, Image, SkPicture } from 'canvaskit-wasm'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { getParentWorldMatrix } from '@lawha/scene-graph/coordinate'
import { computeGraphVisualBounds, type VisualBounds } from '@lawha/scene-graph/geometry'
import type { Mat3 } from '@lawha/scene-graph/matrix'
import type { Vector } from '@lawha/scene-graph/primitives'

import { needsIsolatedBlendLayer, setPaintBlendMode } from '#core/canvas/blend'
import { paintPageBackground } from '#core/canvas/page/background'
import type { RenderOverlays, SkiaRenderer } from '#core/canvas/renderer'

import { liftedLayers } from './lifted'

/** One layer a drag moves, recorded once and drawn each frame where it has moved to. */
interface MovedLayer {
  id: string
  parentId: string
  /** The layer drawn in its parent's space, where it stood when recorded. */
  picture: SkPicture
  x: number
  y: number
  parentWorld: Mat3
  /** Ancestors whose opacity or blend mode applies to it, outermost first. */
  compositing: SceneNode[]
  /** Its world bounds when recorded. */
  bounds: VisualBounds | null
  /**
   * What the page draws over it, for a layer drawn in its place rather than lifted over the
   * page: while it stays clear of these, drawing it over the page draws the same pixels.
   */
  above: VisualBounds[]
}

/** The moving layers without a moving ancestor, which carry the others with them. */
function movingRoots(graph: SceneGraph, movingIds: ReadonlySet<string>): SceneNode[] {
  const roots: SceneNode[] = []
  for (const id of movingIds) {
    const node = graph.getNode(id)
    if (!node) continue
    let parent = node.parentId ? graph.getNode(node.parentId) : undefined
    let nested = false
    while (parent && !nested) {
      nested = movingIds.has(parent.id)
      parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
    }
    if (!nested) roots.push(node)
  }
  return roots
}

/** The ancestors of `node` below the page, nearest first. */
function ancestorsOf(graph: SceneGraph, node: SceneNode): SceneNode[] {
  const ancestors: SceneNode[] = []
  const seen = new Set<string>()
  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent && parent.type !== 'CANVAS' && !seen.has(parent.id)) {
    seen.add(parent.id)
    ancestors.push(parent)
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
  return ancestors
}

function composites(node: SceneNode): boolean {
  return node.opacity < 1 || needsIsolatedBlendLayer(node.blendMode)
}

/**
 * Whether drawing `node` alone over the page, with its compositing ancestors, draws what the
 * page draws for it. A lifted layer is drawn so by the page too. One drawn in its place must not
 * be shaped by what it is drawn through, as a mask before it, a boolean, or an effect cast from
 * its group would, nor share a faded or blended group with others, which the group composites as
 * one.
 */
function drawsAlike(graph: SceneGraph, node: SceneNode, lifted: boolean): boolean {
  if (lifted) return true
  let child = node
  for (const ancestor of ancestorsOf(graph, node)) {
    if (ancestor.type === 'BOOLEAN_OPERATION') return false
    if (ancestor.effects.some((effect) => effect.visible)) return false
    if (composites(ancestor)) return false
    const index = ancestor.childIds.indexOf(child.id)
    for (const siblingId of ancestor.childIds.slice(0, index)) {
      if (graph.getNode(siblingId)?.isMask) return false
    }
    child = ancestor
  }
  return true
}

/** What is drawn after `node` on its page: its later siblings and its ancestors'. */
function drawnAbove(
  graph: SceneGraph,
  node: SceneNode,
  moving: ReadonlySet<string>
): VisualBounds[] {
  const bounds: VisualBounds[] = []
  let child = node
  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent) {
    const index = parent.childIds.indexOf(child.id)
    for (const siblingId of parent.childIds.slice(index + 1)) {
      if (moving.has(siblingId)) continue
      const sibling = computeGraphVisualBounds(graph, [siblingId])
      if (sibling) bounds.push(sibling)
    }
    if (parent.type === 'CANVAS') break
    child = parent
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
  return bounds
}

function overlaps(a: VisualBounds, b: VisualBounds): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

function sameMatrix(a: Mat3, b: Mat3): boolean {
  return a.every((value, index) => value === b[index])
}

/**
 * The frames of a drag that moves layers. The scene layer is otherwise drawn from tiles, and a
 * moving layer would make every frame draw the whole page again, which on a page of thousands
 * of layers, such as an imported PDF, takes far longer than a frame. Instead the page is drawn
 * once without the moving layers, and each frame draws that image and the moving layers'
 * recorded pictures where they have moved to, as the page draws them: lifted out of a clipping
 * frame over everything, as the page draws such a layer, a page child under the page children
 * drawn after it, drawn once apart, or another layer in place while nothing drawn after it
 * covers it. Anything else, such as another layer changing, a layer moving under one drawn
 * over it, or the view moving, gives the frame back to the page, which draws it in full
 * (`packages/core/tests/canvas/renderer/move-preview.test.ts`).
 */
export class MovePreview {
  private key: string | null = null
  private background: Image | null = null
  /**
   * What the page draws after a single moving page child, the layers above it, which each
   * frame draws over it: such a layer moves under them as it does on the page.
   */
  private overlay: Image | null = null
  private layers: MovedLayer[] = []
  /** Set when a layer other than a moving one changed since the page was drawn. */
  private stale = false
  /** The drag whose frames the page draws in full from now on. */
  private declined: string | null = null
  /** How many times this drag drew the page again; a drag that keeps doing so is declined. */
  private rebuilds = 0
  private drag: string | null = null
  private graph: SceneGraph | null = null
  /** Frames drawn from the recorded page since the renderer was made; tests read it. */
  framesDrawn = 0

  /** A layer changed: unless it is one the drag moves, the drawn page no longer holds. */
  noteChange(nodeId: string): void {
    if (this.key && !this.layers.some((layer) => layer.id === nodeId)) this.stale = true
  }

  /**
   * Draws the frame of a drag on `canvas`, which is scaled to canvas units; false when the page
   * must draw it in full instead.
   */
  draw(
    r: SkiaRenderer,
    canvas: Canvas,
    graph: SceneGraph,
    overlays: RenderOverlays,
    sceneVersion: number
  ): boolean {
    const movingIds = overlays.movingIds
    if (!movingIds || movingIds.size === 0 || !r.pageId) {
      this.release()
      this.drag = null
      this.graph = null
      return false
    }
    const drag = `${r.pageId}|${sceneVersion}|${[...movingIds].sort().join(',')}`
    if (drag !== this.drag || graph !== this.graph) {
      this.graph = graph
      this.release()
      this.drag = drag
      this.rebuilds = 0
      this.declined = null
    }
    if (this.declined === drag) return false
    const view = [r.panX, r.panY, r.zoom, r.dpr, r.fontGeneration, r.surface.width()].join('|')
    const key = `${drag}|${view}|${r.surface.height()}`
    if (this.key !== key || this.stale || !this.current(graph)) {
      // A drag that moves the view or other layers draws the page every frame anyway.
      if (this.rebuilds >= 2 || !this.record(r, graph, overlays, movingIds)) {
        this.release()
        this.declined = drag
        return false
      }
      this.rebuilds++
      this.key = key
    }
    if (!this.clearOfLayersAbove(graph)) return false
    this.present(r, canvas, graph)
    this.framesDrawn++
    return true
  }

  /** Whether every moving layer is still where the drag can draw it from its picture. */
  private current(graph: SceneGraph): boolean {
    return this.layers.every((layer) => {
      const node = graph.getNode(layer.id)
      const parent = node?.parentId ? graph.getNode(node.parentId) : undefined
      return (
        !!node &&
        !!parent &&
        node.parentId === layer.parentId &&
        sameMatrix(getParentWorldMatrix(parent, graph), layer.parentWorld)
      )
    })
  }

  /** The offset a layer has moved by, in the world. */
  private worldOffset(graph: SceneGraph, layer: MovedLayer): Vector {
    const node = graph.getNode(layer.id)
    const dx = (node?.x ?? layer.x) - layer.x
    const dy = (node?.y ?? layer.y) - layer.y
    const m = layer.parentWorld
    return { x: m[0] * dx + m[1] * dy, y: m[3] * dx + m[4] * dy }
  }

  private clearOfLayersAbove(graph: SceneGraph): boolean {
    return this.layers.every((layer) => {
      if (!layer.bounds || layer.above.length === 0) return true
      const offset = this.worldOffset(graph, layer)
      const moved = {
        minX: layer.bounds.minX + offset.x,
        minY: layer.bounds.minY + offset.y,
        maxX: layer.bounds.maxX + offset.x,
        maxY: layer.bounds.maxY + offset.y
      }
      return !layer.above.some((above) => overlaps(above, moved))
    })
  }

  private record(
    r: SkiaRenderer,
    graph: SceneGraph,
    overlays: RenderOverlays,
    movingIds: ReadonlySet<string>
  ): boolean {
    this.release()
    const pageId = r.pageId
    if (!pageId) return false
    const roots = movingRoots(graph, movingIds)
    const lifted = new Set(liftedLayers(graph, pageId, movingIds))
    if (roots.length === 0) return false
    for (const root of roots) {
      if (!root.visible || graph.pageOf(root.id) !== pageId) return false
      if (!drawsAlike(graph, root, lifted.has(root.id))) return false
    }
    const pageChildren = graph.getNode(pageId)?.childIds ?? []
    const single = roots.length === 1 && !lifted.has(roots[0].id) ? roots[0] : null
    const split = single?.parentId === pageId ? pageChildren.indexOf(single.id) : -1
    const skipped = new Set(roots.map((root) => root.id))
    if (split >= 0) {
      this.background = this.drawPage(r, graph, overlays, pageChildren.slice(0, split), skipped)
      this.overlay = this.drawPage(
        r,
        graph,
        overlays,
        pageChildren.slice(split + 1),
        skipped,
        false
      )
    } else {
      this.background = this.drawPage(r, graph, overlays, pageChildren, skipped)
    }
    const viewport = r.worldViewport
    // Recorded whole: the layer moves under a viewport that culled it where it stood.
    r.worldViewport = { x: -1e9, y: -1e9, w: 2e9, h: 2e9 }
    try {
      for (const root of roots) {
        const parent = root.parentId ? graph.getNode(root.parentId) : undefined
        if (!parent) return false
        const parentWorld = getParentWorldMatrix(parent, graph)
        const parentAbs = graph.getAbsolutePosition(parent.id)
        const recorder = new r.ck.PictureRecorder()
        try {
          const recording = recorder.beginRecording(r.ck.LTRBRect(-1e7, -1e7, 1e7, 1e7))
          r.renderNode(recording, graph, root.id, overlays, parentAbs.x, parentAbs.y, parentWorld)
          this.layers.push({
            id: root.id,
            parentId: parent.id,
            picture: recorder.finishRecordingAsPicture(),
            x: root.x,
            y: root.y,
            parentWorld,
            compositing: ancestorsOf(graph, root).filter(composites).reverse(),
            bounds: computeGraphVisualBounds(graph, [root.id]),
            above: lifted.has(root.id) || split >= 0 ? [] : drawnAbove(graph, root, movingIds)
          })
        } finally {
          recorder.delete()
        }
      }
    } finally {
      r.worldViewport = viewport
    }
    this.stale = false
    return true
  }

  /**
   * Page children in the viewport, in device pixels, without the moving layers: over the page's
   * colour, or over nothing for the layers drawn above a moving one.
   */
  private drawPage(
    r: SkiaRenderer,
    graph: SceneGraph,
    overlays: RenderOverlays,
    childIds: readonly string[],
    skipped: ReadonlySet<string>,
    withPage = true
  ): Image {
    const surface = r.surface.makeSurface({
      width: r.surface.width(),
      height: r.surface.height(),
      colorType: r.ck.ColorType.RGBA_8888,
      alphaType: r.ck.AlphaType.Premul,
      colorSpace: r.ck.ColorSpace.SRGB
    })
    try {
      const canvas = surface.getCanvas()
      if (withPage) {
        paintPageBackground(r, canvas, { x: r.panX * r.dpr, y: r.panY * r.dpr }, r.zoom * r.dpr)
      } else {
        canvas.clear(r.ck.TRANSPARENT)
      }
      canvas.save()
      canvas.scale(r.dpr, r.dpr)
      canvas.translate(r.panX, r.panY)
      canvas.scale(r.zoom, r.zoom)
      const without: RenderOverlays = { ...overlays, movingIds: undefined, liftedIds: skipped }
      for (const childId of childIds) r.renderNode(canvas, graph, childId, without)
      canvas.restore()
      surface.flush()
      return surface.makeImageSnapshot()
    } finally {
      surface.delete()
    }
  }

  private present(r: SkiaRenderer, canvas: Canvas, graph: SceneGraph): void {
    const background = this.background
    if (!background) return
    canvas.save()
    canvas.scale(1 / r.dpr, 1 / r.dpr)
    canvas.drawImage(background, 0, 0, null)
    canvas.restore()
    canvas.save()
    canvas.translate(r.panX, r.panY)
    canvas.scale(r.zoom, r.zoom)
    for (const layer of this.layers) {
      const node = graph.getNode(layer.id)
      if (!node) continue
      const paints = layer.compositing.map((ancestor) => {
        const paint = new r.ck.Paint()
        paint.setAlphaf(ancestor.opacity)
        setPaintBlendMode(r, paint, ancestor.blendMode)
        return paint
      })
      canvas.save()
      try {
        for (const paint of paints) canvas.saveLayer(paint)
        canvas.concat(layer.parentWorld)
        canvas.translate(node.x - layer.x, node.y - layer.y)
        canvas.drawPicture(layer.picture)
      } finally {
        canvas.restoreToCount(canvas.getSaveCount() - paints.length)
        canvas.restore()
        for (const paint of paints) paint.delete()
      }
    }
    canvas.restore()
    if (this.overlay) {
      canvas.save()
      canvas.scale(1 / r.dpr, 1 / r.dpr)
      canvas.drawImage(this.overlay, 0, 0, null)
      canvas.restore()
    }
  }

  /** Frees the drawn page and the pictures. */
  release(): void {
    this.background?.delete()
    this.background = null
    this.overlay?.delete()
    this.overlay = null
    for (const layer of this.layers) layer.picture.delete()
    this.layers = []
    this.key = null
    this.stale = false
  }
}
