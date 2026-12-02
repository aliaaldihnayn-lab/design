import { pick } from 'es-toolkit'

import { TRANSFORM_FIELDS } from '@lawha/scene-graph/fields'
import { createsComponentCycle } from '@lawha/scene-graph/instances'

import { assertNodeEditable } from '#core/editor/capabilities'
import { acceptsChildren, prepareSlotEdits } from '#core/editor/components/slots'
import type { EditorContext } from '#core/editor/types'
import { computeLayout } from '#core/layout'

import { arrangeRefusal, zOrderedChildIds, type ZOrderMove } from './z-order'

export function createStructureReorderActions(ctx: EditorContext) {
  function doReorderChild(nodeId: string, parentId: string, insertIndex: number) {
    assertNodeEditable(ctx.graph, nodeId)
    assertNodeEditable(ctx.graph, parentId)
    const node = ctx.graph.getNode(nodeId)
    if (!node) return

    if (node.parentId !== parentId) {
      const absPos = ctx.graph.getAbsolutePosition(nodeId)
      const parentAbs = ctx.graph.getAbsolutePosition(parentId)
      ctx.graph.updateNode(nodeId, { x: absPos.x - parentAbs.x, y: absPos.y - parentAbs.y })
    }

    ctx.graph.insertChildAt(nodeId, parentId, insertIndex)
    computeLayout(ctx.graph, parentId)
    ctx.runLayoutForNode(parentId)
  }

  function reorderInAutoLayout(nodeId: string, parentId: string, insertIndex: number) {
    const parent = ctx.graph.getNode(parentId)
    if (!parent || parent.layoutMode === 'NONE') return

    const node = ctx.graph.getNode(nodeId)
    if (!node) return
    const origParentId = node.parentId ?? ctx.state.currentPageId
    const origX = node.x
    const origY = node.y
    const origIndex = ctx.graph.getNode(origParentId)?.childIds.indexOf(nodeId) ?? -1
    if (!prepareSlotEdits(ctx, [origParentId, parentId])) return

    doReorderChild(nodeId, parentId, insertIndex)

    ctx.undo.push({
      label: 'Reorder',
      forward: () => {
        doReorderChild(nodeId, parentId, insertIndex)
      },
      inverse: () => {
        ctx.graph.insertChildAt(nodeId, origParentId, origIndex >= 0 ? origIndex : 0)
        ctx.graph.updateNode(nodeId, { x: origX, y: origY })
        computeLayout(ctx.graph, origParentId)
        ctx.runLayoutForNode(origParentId)
        if (origParentId !== parentId) {
          computeLayout(ctx.graph, parentId)
          ctx.runLayoutForNode(parentId)
        }
      }
    })
  }

  /**
   * Moves a layer to `insertIndex` among `newParentId`'s children, counted without the layer. A
   * new parent keeps the layer where it is drawn, as moving it into a frame on the canvas does, and
   * is refused when it would put a component inside itself.
   */
  function reorderChildWithUndo(nodeId: string, newParentId: string, insertIndex: number) {
    assertNodeEditable(ctx.graph, nodeId)
    assertNodeEditable(ctx.graph, newParentId)
    const node = ctx.graph.getNode(nodeId)
    if (!node) return
    const origParentId = node.parentId ?? ctx.state.currentPageId
    const reparents = origParentId !== newParentId
    if (reparents && createsComponentCycle(ctx.graph, nodeId, newParentId)) return
    if (!prepareSlotEdits(ctx, [origParentId, newParentId])) return
    const origIndex = ctx.graph.getNode(origParentId)?.childIds.indexOf(nodeId) ?? 0
    const origPlace = pick(node, TRANSFORM_FIELDS)

    const place = () => {
      if (reparents) ctx.graph.reparentNode(nodeId, newParentId)
      ctx.graph.insertChildAt(nodeId, newParentId, insertIndex)
      ctx.runLayoutForNode(newParentId)
      if (reparents) ctx.runLayoutForNode(origParentId)
    }
    place()

    ctx.undo.push({
      label: 'Reorder',
      forward: place,
      inverse: () => {
        ctx.graph.insertChildAt(nodeId, origParentId, origIndex)
        ctx.graph.updateNode(nodeId, origPlace)
        ctx.runLayoutForNode(origParentId)
        if (reparents) ctx.runLayoutForNode(newParentId)
      }
    })
  }

  /**
   * Puts a frame's children in `childIds`. Only the children it moves need to be editable, so a
   * read-only library layer that keeps its place does not block reordering its siblings.
   */
  function applyChildOrder(parentId: string, childIds: readonly string[]) {
    assertNodeEditable(ctx.graph, parentId)
    const current = ctx.graph.getNode(parentId)?.childIds ?? []
    const moved = childIds.filter((childId, index) => current[index] !== childId)
    for (const childId of moved) assertNodeEditable(ctx.graph, childId)
    for (const [index, childId] of childIds.entries()) {
      if (ctx.graph.getNode(parentId)?.childIds[index] === childId) continue
      ctx.graph.insertChildAt(childId, parentId, index)
    }
    ctx.runLayoutForNode(parentId)
    ctx.requestRender()
  }

  /** Puts a frame's children in `order` as one undo step, laying the frame out once. */
  function setChildOrder(parentId: string, order: readonly string[], label = 'Reorder') {
    const before = ctx.graph.getNode(parentId)?.childIds
    if (!before || order.every((id, index) => id === before[index])) return
    if (!prepareSlotEdits(ctx, [parentId])) return
    const previous = [...before]
    const next = [...order]
    applyChildOrder(parentId, next)
    ctx.undo.push({
      label,
      forward: () => applyChildOrder(parentId, next),
      inverse: () => applyChildOrder(parentId, previous)
    })
  }

  function moveSelectionInZOrder(label: string, move: ZOrderMove) {
    const selectedIds = ctx.state.selectedIds
    for (const id of selectedIds) assertNodeEditable(ctx.graph, id)
    const parentIds = new Set<string>()
    for (const id of selectedIds) {
      const parentId = ctx.graph.getNode(id)?.parentId
      if (parentId) parentIds.add(parentId)
    }

    const refusal = [...selectedIds]
      .map((id) => arrangeRefusal(ctx.graph, id))
      .find((found) => found !== null)
    // Front ends say why, and offer the main component or detaching the instance.
    if (refusal) ctx.emitEditorEvent('arrange:refused', refusal)

    const before = new Map<string, string[]>()
    const after = new Map<string, string[]>()
    for (const parentId of parentIds) {
      // As in Figma, an instance's own layers keep the component's order; slots are its content.
      if (!acceptsChildren(ctx, parentId)) continue
      const childIds = ctx.graph.getNode(parentId)?.childIds
      if (!childIds) continue
      const next = zOrderedChildIds(childIds, selectedIds, move)
      if (next.every((id, index) => id === childIds[index])) continue
      before.set(parentId, [...childIds])
      after.set(parentId, next)
    }
    if (after.size === 0) return

    // One step: a slot the instance did not own yet is claimed first, so the new order is its own.
    ctx.undo.runBatch(label, () => {
      if (!prepareSlotEdits(ctx, after.keys())) return
      for (const [parentId, childIds] of after) applyChildOrder(parentId, childIds)
      ctx.undo.push({
        label,
        forward: () => {
          for (const [parentId, childIds] of after) applyChildOrder(parentId, childIds)
        },
        inverse: () => {
          for (const [parentId, childIds] of before) applyChildOrder(parentId, childIds)
        }
      })
    })
  }

  const bringForward = () => moveSelectionInZOrder('Bring forward', 'forward')
  const sendBackward = () => moveSelectionInZOrder('Send backward', 'backward')
  const bringToFront = () => moveSelectionInZOrder('Bring to front', 'front')
  const sendToBack = () => moveSelectionInZOrder('Send to back', 'back')

  return {
    /** Why Arrange leaves `nodeId` in place, or null when it moves it. */
    arrangeRefusal: (nodeId: string) => arrangeRefusal(ctx.graph, nodeId),
    reorderInAutoLayout,
    setChildOrder,
    reorderChildWithUndo,
    bringForward,
    sendBackward,
    bringToFront,
    sendToBack
  }
}
