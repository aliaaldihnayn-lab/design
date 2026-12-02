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
