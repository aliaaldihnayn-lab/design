import type { SceneNode } from '@lawha/scene-graph'

import type { LayerKind } from './types'

const TYPE_KINDS: Partial<Record<SceneNode['type'], LayerKind>> = {
  FRAME: 'frame',
  SECTION: 'section',
  GROUP: 'group',
  COMPONENT: 'component',
  COMPONENT_SET: 'component-set',
  INSTANCE: 'instance',
  TEXT: 'text',
  RECTANGLE: 'rectangle',
  ROUNDED_RECTANGLE: 'rectangle',
  ELLIPSE: 'ellipse',
  POLYGON: 'polygon',
  STAR: 'polygon',
  LINE: 'line',
  VECTOR: 'vector',
  BOOLEAN_OPERATION: 'vector',
  STICKY: 'sticky',
  SHAPE_WITH_TEXT: 'shape',
  CONNECTOR: 'connector'
}

/**
 * Whether a frame is a slice: an export region with nothing to draw. Lawha keeps slices as empty
 * frames, as `create_slice` makes them, so one has no paint, no effects and no children, and
 * either exports or is named a slice.
 */
function isSlice(node: SceneNode): boolean {
  if (node.type !== 'FRAME' || node.childIds.length > 0) return false
  const paints = [...node.fills, ...node.strokes].some((paint) => paint.visible)
  if (paints || node.effects.some((effect) => effect.visible)) return false
  return node.exportSettings.length > 0 || /^slice\b/i.test(node.name)
}

/** Every kind a layer is: its type's, and image, mask, or slice where those apply. */
export function layerKinds(node: SceneNode): LayerKind[] {
  const kinds: LayerKind[] = []
  const own = TYPE_KINDS[node.type]
  if (own) kinds.push(own)
  if (node.fills.some((fill) => fill.type === 'IMAGE' && fill.visible)) kinds.push('image')
  if (node.isMask) kinds.push('mask')
  if (isSlice(node)) kinds.push('slice')
  return kinds
}
