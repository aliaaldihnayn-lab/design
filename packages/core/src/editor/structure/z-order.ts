import type { SceneGraph } from '@lawha/scene-graph'
import { slotScope } from '@lawha/scene-graph/slots'

/** Where Arrange moves layers among their siblings: one step, or to the end of the stack. */
export type ZOrderMove = 'forward' | 'backward' | 'front' | 'back'

export const Z_ORDER_MOVES = ['forward', 'backward', 'front', 'back'] as const

/** One step: each selected layer passes the unselected sibling above or below it. */
function moveAdjacent(
  childIds: readonly string[],
  selectedIds: ReadonlySet<string>,
  direction: 'forward' | 'backward'
) {
  const result = [...childIds]
  const start = direction === 'forward' ? result.length - 2 : 1
  const end = direction === 'forward' ? -1 : result.length
  const step = direction === 'forward' ? -1 : 1
  for (let index = start; index !== end; index += step) {
    const neighborIndex = index - step
    const current = result[index]
    const neighbor = result[neighborIndex]
    if (current && neighbor && selectedIds.has(current) && !selectedIds.has(neighbor)) {
      result[index] = neighbor
      result[neighborIndex] = current
    }
  }
  return result
}

/**
 * A parent's children, bottom first, after Arrange moves the selected ones as Figma does: the
 * selected layers keep their order among themselves, and layers already at the end stay.
 */
export function zOrderedChildIds(
  childIds: readonly string[],
  selectedIds: ReadonlySet<string>,
  move: ZOrderMove
): string[] {
  if (move === 'forward' || move === 'backward') return moveAdjacent(childIds, selectedIds, move)
  const selected = childIds.filter((id) => selectedIds.has(id))
  const others = childIds.filter((id) => !selectedIds.has(id))
  return move === 'front' ? [...others, ...selected] : [...selected, ...others]
}

/** A layer Arrange leaves in place: one of an instance's own layers, which keep its component's order. */
export interface ArrangeRefusal {
  layerId: string
  instanceId: string
}

/**
 * Why Arrange cannot move `nodeId`, or null when it can. As in Figma, an instance's own layers keep
 * its component's order; a slot's content is the instance's own and moves.
 */
export function arrangeRefusal(graph: SceneGraph, nodeId: string): ArrangeRefusal | null {
  const parentId = graph.getNode(nodeId)?.parentId
  if (!parentId) return null
  const scope = slotScope(graph, parentId)
  if (scope.kind !== 'locked' || scope.owner.type !== 'INSTANCE') return null
  return { layerId: nodeId, instanceId: scope.owner.id }
}
