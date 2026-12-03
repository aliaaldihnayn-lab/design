import type { Canvas } from 'canvaskit-wasm'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { getParentWorldMatrix } from '@lawha/scene-graph/coordinate'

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

/**
 * Draws the page's layers with the lifted ones left out of their places, then the lifted layers
 * over everything, each placed by its parent's world matrix and cut by no frame.
 */
export function renderWithLiftedLayers(
  r: Pick<SkiaRenderer, 'renderNode'>,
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
    canvas.save()
    canvas.concat(parentWorld)
    r.renderNode(canvas, graph, id, overlays, parentAbs.x, parentAbs.y, parentWorld)
    canvas.restore()
  }
}
