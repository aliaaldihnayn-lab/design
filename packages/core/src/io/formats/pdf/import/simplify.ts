import type {
  SceneGraph,
  SceneNode,
  Vector,
  VectorNetwork,
  VectorSegment
} from '@lawha/scene-graph'
import { getWorldMatrix } from '@lawha/scene-graph/coordinate'
import { computeGraphVisualBounds, type VisualBounds } from '@lawha/scene-graph/geometry'
import { fitEnclosingGroups } from '@lawha/scene-graph/group-bounds'
import Matrix from '@lawha/scene-graph/matrix'
import type { Vector } from '@lawha/scene-graph/primitives'

import { ungroupNode } from '#core/editor/structure/group/ungroup'

/**
 * How far a text's glyphs may reach past its box, in ems: sideways the overhang of slanted faces
 * and swashes, up and down marks set above the ascent or below the descent. A clip that keeps
 * this much room around a text cuts none of it.
 */
const TEXT_INK_MARGIN_EM = { x: 0.25, y: 0.1 }
const EPSILON = 1e-3
/** What the SVG reader names a group the drawing made rather than one the file named. */
const DRAWN_GROUP_NAME = 'Group'

function isPassThroughGroup(node: SceneNode): boolean {
  return (
    node.type === 'GROUP' &&
    !node.isMask &&
    node.visible &&
    node.opacity === 1 &&
    (node.blendMode === 'PASS_THROUGH' || node.blendMode === 'NORMAL') &&
    node.effects.length === 0
  )
}

function isCurved(segment: VectorSegment): boolean {
  const { tangentStart, tangentEnd } = segment
  return !!(tangentStart.x || tangentStart.y || tangentEnd.x || tangentEnd.y)
}

/**
 * The boxes around the curves of a shape of one loop whose straight runs lie along the edges of
 * its `width` by `height` box and whose other points only join curves, in its own space; null for
 * any other shape. Such a shape fills its whole box apart from those boxes: a rectangle, rounded
 * or not.
 */
function curveBoxes(network: VectorNetwork, width: number, height: number): VisualBounds[] | null {
  const tolerance = EPSILON * Math.max(1, width, height)
  const near = (value: number, target: number) => Math.abs(value - target) <= tolerance
  const onSide = (value: number, size: number) => near(value, 0) || near(value, size)
  const within = (value: number, size: number) => value >= -tolerance && value <= size + tolerance
  const onEdge = ({ x, y }: Vector) =>
    (onSide(x, width) && within(y, height)) || (onSide(y, height) && within(x, width))
  // A point off the edges may only join curves, as where a corner's arc is drawn in pieces.
  for (const [index, vertex] of network.vertices.entries()) {
    if (onEdge(vertex)) continue
    const joins = network.segments.filter(({ start, end }) => start === index || end === index)
    if (joins.length !== 2 || !joins.every(isCurved)) return null
  }
  const boxes: VisualBounds[] = []
  for (const segment of network.segments) {
    const start = network.vertices.at(segment.start)
    const end = network.vertices.at(segment.end)
    if (!start || !end) return null
    if (!isCurved(segment)) {
      // A straight run lies along one edge of the box.
      const alongEdge =
        (near(start.x, end.x) && onSide(start.x, width)) ||
        (near(start.y, end.y) && onSide(start.y, height))
      if (!alongEdge) return null
      continue
    }
    // A curve stays within its control points' box.
    const xs = [start.x, start.x + segment.tangentStart.x, end.x + segment.tangentEnd.x, end.x]
    const ys = [start.y, start.y + segment.tangentStart.y, end.y + segment.tangentEnd.y, end.y]
    boxes.push({
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys)
    })
  }
  return boxes
}

/**
 * Where an unturned clip shape cuts, in the world: its box, and the boxes around its curves
 * (`curveBoxes`), outside which it fills the box. Null for any other shape.
 */
function clipArea(
  graph: SceneGraph,
  node: SceneNode
): { box: VisualBounds; corners: VisualBounds[] } | null {
  const network = node.vectorNetwork
  if (node.type !== 'VECTOR' || !network || network.vertices.length < 4) return null
  if (network.regions.length !== 1 || network.regions[0].loops.length !== 1) return null
  const corners = curveBoxes(network, node.width, node.height)
  if (!corners) return null
  const world = getWorldMatrix(node, graph)
  // Turned or mirrored, the box is no longer the rectangle drawn.
  if (Math.abs(world[1]) > 1e-9 || Math.abs(world[3]) > 1e-9 || world[0] <= 0 || world[4] <= 0) {
    return null
  }
  const toWorld = (bounds: VisualBounds): VisualBounds => {
    const rect = Matrix.mapRect(world, {
      x: bounds.minX,
      y: bounds.minY,
      width: bounds.maxX - bounds.minX,
      height: bounds.maxY - bounds.minY
    })
    return { minX: rect.x, minY: rect.y, maxX: rect.x + rect.width, maxY: rect.y + rect.height }
  }
  return {
    box: toWorld({ minX: 0, minY: 0, maxX: node.width, maxY: node.height }),
    corners: corners.map(toWorld)
  }
}

/** What the layers draw, with room for the ink of every text among them. */
function inkBounds(graph: SceneGraph, ids: string[]): VisualBounds | null {
  let bounds = computeGraphVisualBounds(graph, ids)
  if (!bounds) return null
  const visit = (id: string) => {
    const node = graph.getNode(id)
    if (!node?.visible || !bounds) return
    if (node.type === 'TEXT') {
      const box = graph.getAbsoluteBounds(node.id)
      const x = node.fontSize * TEXT_INK_MARGIN_EM.x
      const y = node.fontSize * TEXT_INK_MARGIN_EM.y
      bounds = {
        minX: Math.min(bounds.minX, box.x - x),
        minY: Math.min(bounds.minY, box.y - y),
        maxX: Math.max(bounds.maxX, box.x + box.width + x),
        maxY: Math.max(bounds.maxY, box.y + box.height + y)
      }
    }
    for (const childId of node.childIds) visit(childId)
  }
  for (const id of ids) visit(id)
  return bounds
}

function overlaps(a: VisualBounds, b: VisualBounds): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
}

function contains(outer: VisualBounds, inner: VisualBounds): boolean {
  return (
    inner.minX >= outer.minX - EPSILON &&
    inner.minY >= outer.minY - EPSILON &&
    inner.maxX <= outer.maxX + EPSILON &&
    inner.maxY <= outer.maxY + EPSILON
  )
}

/**
 * The clip of a clip group (a mask group drawn from one shape, then what it clips) that cuts
 * nothing: an unturned rectangle, rounded or not, around everything the group's other layers
 * draw, with none of it in a rounded corner.
 */
function idleClip(graph: SceneGraph, group: SceneNode): SceneNode | null {
  if (!isPassThroughGroup(group) || group.childIds.length < 2) return null
  const [mask, ...content] = graph.getChildren(group.id)
  if (mask.type !== 'GROUP' || !mask.isMask || mask.maskType !== 'VECTOR') return null
  // Masks among the clipped layers would reach further once they left the group.
  if (content.some((node) => node.isMask)) return null
  const shapes = graph.getChildren(mask.id)
  if (!mask.visible || shapes.length !== 1 || !shapes[0].visible) return null
  const clip = clipArea(graph, shapes[0])
  if (!clip) return null
  const drawn = inkBounds(
    graph,
    content.map((node) => node.id)
  )
  if (!drawn) return mask
  const cuts = !contains(clip.box, drawn) || clip.corners.some((corner) => overlaps(corner, drawn))
  return cuts ? null : mask
}

/**
 * A group the drawing made around one layer, which draws the same without it. A group with a
 * name of its own, such as an Illustrator layer, stays.
 */
function isRedundantWrapper(graph: SceneGraph, group: SceneNode): boolean {
  if (!isPassThroughGroup(group) || group.childIds.length !== 1) return false
  if (group.name !== DRAWN_GROUP_NAME) return false
  const child = graph.getNode(group.childIds[0])
  return !!child && !child.isMask
}

/**
 * Removes what a PDF's drawing instructions wrap its marks in but leaves no mark of: clips that
 * cut nothing, as printers set around every box, and groups around a single layer. Every page
 * draws the same pixels with far fewer layers, so selecting, dragging and drawing them stays
 * quick (`packages/core/tests/io/formats/pdf/simplify.test.ts`).
 */
export function simplifyImportedLayers(graph: SceneGraph, rootId: string): void {
  const touched = new Set<string>()
  const visit = (id: string) => {
    const node = graph.getNode(id)
    if (!node) return
    // A copy: ungrouping a child adds its layers to this list.
    for (const childId of node.childIds.slice()) visit(childId)
    if (id === rootId || !node.parentId) return
    const mask = idleClip(graph, node)
    if (mask) graph.deleteNode(mask.id)
    if (mask || isRedundantWrapper(graph, node)) {
      touched.add(node.parentId)
      ungroupNode(graph, node.id)
    }
  }
  visit(rootId)
  fitEnclosingGroups(
    graph,
    [...touched].filter((id) => graph.getNode(id))
  )
}
