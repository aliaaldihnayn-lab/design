import type { Canvas } from 'canvaskit-wasm'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { getParentWorldMatrix } from '@lawha/scene-graph/coordinate'

import { needsIsolatedBlendLayer, setPaintBlendMode } from '#core/canvas/blend'
import type { RenderOverlays, SkiaRenderer } from '#core/canvas/renderer'

function clipsChildren(node: SceneNode): boolean {
  return (
    node.clipsContent &&
    (node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'INSTANCE')
  )
}

/** Whether a frame above `node` on its page cuts what the layer draws to the frame's box. */
function hasClippingAncestor(graph: SceneGraph, node: SceneNode): boolean {
  const seen = new Set<string>()
  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent && parent.type !== 'CANVAS' && !seen.has(parent.id)) {
    if (clipsChildren(parent)) return true
    seen.add(parent.id)
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
  return false
}

/** Whether `node` lies under one of `ids`, so drawing that layer draws it too. */
function hasAncestorIn(graph: SceneGraph, node: SceneNode, ids: ReadonlySet<string>): boolean {
  const seen = new Set<string>()
  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent && !seen.has(parent.id)) {
    if (ids.has(parent.id)) return true
    seen.add(parent.id)
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
  return false
}

/**
 * The moving layers a frame would clip, on the canvas's page: these draw over the page out of
 * their frames' clips, so a layer dragged out of its frame stays in sight until it is dropped.
 * A layer under another moving layer is drawn with it.
 */
export function liftedLayers(
  graph: SceneGraph,
  pageId: string,
  movingIds: ReadonlySet<string> | undefined
): string[] {
  if (!movingIds || movingIds.size === 0) return []
  const lifted: string[] = []
  for (const id of movingIds) {
    const node = graph.getNode(id)
    if (!node?.visible || graph.pageOf(id) !== pageId) continue
    if (hasAncestorIn(graph, node, movingIds) || !hasClippingAncestor(graph, node)) continue
    lifted.push(id)
  }
  return lifted
}

/** The ancestors of `node` whose opacity or blend mode applies to all they hold, outermost first. */
function compositingAncestors(graph: SceneGraph, node: SceneNode): SceneNode[] {
  const ancestors: SceneNode[] = []
  const seen = new Set<string>()
  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent && parent.type !== 'CANVAS' && !seen.has(parent.id)) {
    seen.add(parent.id)
    if (parent.opacity < 1 || needsIsolatedBlendLayer(parent.blendMode)) ancestors.unshift(parent)
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
  return ancestors
}

/**
 * Draws the page's layers with the lifted ones left out of their places, then the lifted layers
 * over everything, each placed by its parent's world matrix and cut by no frame. A lifted layer
 * keeps the opacity and blend mode of the frames that hold it, as Figma draws a dragged layer.
 */
export function renderWithLiftedLayers(
  r: SkiaRenderer,
  canvas: Canvas,
  graph: SceneGraph,
  lifted: readonly string[],
  overlays: RenderOverlays,
  drawPage: (overlays: RenderOverlays) => void
): void {
  drawPage({ ...overlays, liftedIds: new Set(lifted) })
  for (const id of lifted) {
    const node = graph.getNode(id)
    const parent = node?.parentId ? graph.getNode(node.parentId) : undefined
    if (!node || !parent) continue
    const parentWorld = getParentWorldMatrix(parent, graph)
    const parentAbs = graph.getAbsolutePosition(parent.id)
    const layers = compositingAncestors(graph, node).map((ancestor) => {
      const paint = new r.ck.Paint()
      paint.setAlphaf(ancestor.opacity)
      setPaintBlendMode(r, paint, ancestor.blendMode)
      return paint
    })
    canvas.save()
    try {
      for (const paint of layers) canvas.saveLayer(paint)
      canvas.concat(parentWorld)
      r.renderNode(canvas, graph, id, overlays, parentAbs.x, parentAbs.y, parentWorld)
    } finally {
      canvas.restoreToCount(canvas.getSaveCount() - layers.length)
      canvas.restore()
      for (const paint of layers) paint.delete()
    }
  }
}
