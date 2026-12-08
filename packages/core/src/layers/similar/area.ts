import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { getWorldMatrix } from '@lawha/scene-graph/coordinate'
import Matrix from '@lawha/scene-graph/matrix'
import type { Rect } from '@lawha/scene-graph/primitives'

/** A layer's outline on the canvas: its box's four corners, rotated and skewed as drawn. */
export interface LayerOutline {
  /** Interleaved `x, y` corners in canvas coordinates. */
  corners: number[]
  /** The axis-aligned box around them, to reject far layers cheaply. */
  bounds: Rect
}

export function layerOutline(node: SceneNode, graph: Pick<SceneGraph, 'getNode'>): LayerOutline {
  const corners = Matrix.mapPoints(getWorldMatrix(node, graph), [
    0,
    0,
    node.width,
    0,
    node.width,
    node.height,
    0,
    node.height
  ])
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = 0; i < corners.length; i += 2) {
    minX = Math.min(minX, corners[i])
    maxX = Math.max(maxX, corners[i])
    minY = Math.min(minY, corners[i + 1])
    maxY = Math.max(maxY, corners[i + 1])
  }
  return { corners, bounds: { x: minX, y: minY, width: maxX - minX, height: maxY - minY } }
}

function boxesTouch(a: Rect, b: Rect): boolean {
  return (
    a.x <= b.x + b.width && b.x <= a.x + a.width && a.y <= b.y + b.height && b.y <= a.y + a.height
  )
}

/** Whether the corners projected on an axis stay apart from the rectangle's projection. */
function separatedOn(axisX: number, axisY: number, corners: readonly number[], area: Rect) {
  let minA = Infinity
  let maxA = -Infinity
  for (let i = 0; i < corners.length; i += 2) {
    const p = corners[i] * axisX + corners[i + 1] * axisY
    minA = Math.min(minA, p)
    maxA = Math.max(maxA, p)
  }
  let minB = Infinity
  let maxB = -Infinity
  for (const [x, y] of [
    [area.x, area.y],
    [area.x + area.width, area.y],
    [area.x + area.width, area.y + area.height],
    [area.x, area.y + area.height]
  ]) {
    const p = x * axisX + y * axisY
    minB = Math.min(minB, p)
    maxB = Math.max(maxB, p)
  }
  return maxA < minB || maxB < minA
}

/**
 * Whether the drawn outline of a layer touches an area, by separating axes: a rotated layer whose
 * box only covers a corner of the area does not count, which its axis-aligned bounds would.
 */
export function outlineTouches(outline: LayerOutline, area: Rect): boolean {
  if (!boxesTouch(outline.bounds, area)) return false
  const { corners } = outline
  for (let i = 0; i < corners.length; i += 2) {
    const j = (i + 2) % corners.length
    const edgeX = corners[j] - corners[i]
    const edgeY = corners[j + 1] - corners[i + 1]
    // A line has no height: its two zero-length edges give no axis.
    if (edgeX === 0 && edgeY === 0) continue
    if (separatedOn(-edgeY, edgeX, corners, area)) return false
  }
  return true
}

/** Whether the whole drawn outline of a layer lies inside an area. */
export function outlineInside(outline: LayerOutline, area: Rect): boolean {
  const { bounds } = outline
  return (
    bounds.x >= area.x &&
    bounds.y >= area.y &&
    bounds.x + bounds.width <= area.x + area.width &&
    bounds.y + bounds.height <= area.y + area.height
  )
}
