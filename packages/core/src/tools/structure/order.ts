import * as v from 'valibot'

import { arrangeRefusal, Z_ORDER_MOVES, zOrderedChildIds } from '#core/editor/structure/z-order'
import { defineTool, requireNodes } from '#core/tools/schema'

export const reorderNodes = defineTool({
  name: 'reorder_nodes',

  description:
    'Change the stacking order of layers among their siblings, as Arrange does: forward or backward by one layer, or to the front or back. Several layers keep their order among themselves; in an auto layout frame the order is the flow order.',
  execution: { kind: 'sync', mutation: 'document' },
  input: v.strictObject({
    ids: v.pipe(v.array(v.string()), v.minLength(1), v.description('Node IDs to move')),
    to: v.pipe(
      v.picklist(Z_ORDER_MOVES),
      v.description('forward or backward by one layer, or to the front (top) or back (bottom)')
    )
  }),
  execute: (figma, { ids, to }) => {
    const nodes = requireNodes(figma, ids)
    if (!nodes) return { error: 'One or more node IDs were not found' }
    const selected = new Set(nodes.map((node) => node.id))
    const parents = new Map(
      nodes.flatMap((node) => (node.parent ? [[node.parent.id, node.parent]] : []))
    )
    for (const node of nodes) {
      const refusal = arrangeRefusal(figma.graph, node.id)
      if (!refusal) continue
      const mainComponent = figma.graph.getMainComponent(refusal.instanceId)
      const instance = figma.graph.getNode(refusal.instanceId)
      return {
        error: `${node.name} is inside an instance of ${mainComponent?.name ?? instance?.name ?? 'a component'}. Reorder it in the main component, or detach the instance.`,
        instance_id: refusal.instanceId,
        main_component_id: mainComponent?.id ?? null
      }
    }
    const moved: Record<string, string[]> = {}
    for (const parent of parents.values()) {
      const childIds = parent.children.map((child) => child.id)
      const order = zOrderedChildIds(childIds, selected, to)
      for (const [index, id] of order.entries()) {
        if (parent.children[index]?.id === id) continue
        const child = figma.getNodeById(id)
        if (child) parent.insertChild(index, child)
      }
      moved[parent.id] = parent.children.map((child) => child.id)
    }
    return { children: moved }
  }
})
