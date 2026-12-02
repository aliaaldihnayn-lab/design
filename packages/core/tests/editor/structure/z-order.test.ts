import { describe, expect, test } from 'bun:test'

import { createEditor } from '@lawha/core'
import { ownsSlotContent, slotPropertyId } from '@lawha/scene-graph/slots'

function setupEditor() {
  const editor = createEditor()
  const pageId = editor.state.currentPageId
  const nodes = ['A', 'B', 'C', 'D'].map((name) =>
    editor.graph.createNode('RECTANGLE', pageId, { name, width: 10, height: 10 })
  )
  return { editor, pageId, nodes }
}

function childNames(editor: ReturnType<typeof createEditor>, pageId: string) {
  return editor.graph.getChildren(pageId).map((node) => node.name)
}

describe('z-order actions', () => {
  test('moves a contiguous selection forward and backward by one layer', () => {
    const { editor, pageId, nodes } = setupEditor()
    editor.select([nodes[1]?.id ?? '', nodes[2]?.id ?? ''])

    editor.bringForward()
    expect(childNames(editor, pageId)).toEqual(['A', 'D', 'B', 'C'])

    editor.sendBackward()
    expect(childNames(editor, pageId)).toEqual(['A', 'B', 'C', 'D'])
  })

  test('preserves selected relative order when moving to front or back', () => {
    const { editor, pageId, nodes } = setupEditor()
    editor.select([nodes[0]?.id ?? '', nodes[2]?.id ?? ''])

    editor.bringToFront()
    expect(childNames(editor, pageId)).toEqual(['B', 'D', 'A', 'C'])

    editor.sendToBack()
    expect(childNames(editor, pageId)).toEqual(['A', 'C', 'B', 'D'])
  })

  test('records z-order changes in undo history', () => {
    const { editor, pageId, nodes } = setupEditor()
    editor.select([nodes[1]?.id ?? ''])

    editor.bringForward()
    expect(childNames(editor, pageId)).toEqual(['A', 'C', 'B', 'D'])

    editor.undoAction()
    expect(childNames(editor, pageId)).toEqual(['A', 'B', 'C', 'D'])

    editor.redoAction()
    expect(childNames(editor, pageId)).toEqual(['A', 'C', 'B', 'D'])
  })

  test('grouping takes the topmost layer’s place, and ungrouping and undo keep the stack', () => {
    // Recorded in Figma desktop 126: grouping A and C of A, B, C, D gives B, Group 1, D.
    const { editor, pageId, nodes } = setupEditor()
    editor.select([nodes[2]?.id ?? '', nodes[0]?.id ?? ''])

    editor.groupSelected()
    expect(childNames(editor, pageId)).toEqual(['B', 'Group 1', 'D'])
    const [groupId] = [...editor.state.selectedIds]
    expect(editor.graph.getChildren(groupId ?? '').map((node) => node.name)).toEqual(['A', 'C'])

    editor.undoAction()
    expect(childNames(editor, pageId)).toEqual(['A', 'B', 'C', 'D'])

    editor.redoAction()
    expect(childNames(editor, pageId)).toEqual(['B', 'Group 1', 'D'])
    editor.ungroupSelected()
    expect(childNames(editor, pageId)).toEqual(['B', 'A', 'C', 'D'])

    editor.undoAction()
    expect(childNames(editor, pageId)).toEqual(['B', 'Group 1', 'D'])
  })

  test('leaves the order and history alone when the selection is already at the end', () => {
    const { editor, pageId, nodes } = setupEditor()
    editor.select([nodes[3]?.id ?? ''])
    editor.bringForward()
    editor.bringToFront()
    editor.select([nodes[0]?.id ?? ''])
    editor.sendBackward()
    editor.sendToBack()
    expect(childNames(editor, pageId)).toEqual(['A', 'B', 'C', 'D'])
    expect(editor.undo.canUndo).toBe(false)
  })

  test('moves layers of several parents as one undo step', () => {
    const { editor, pageId, nodes } = setupEditor()
    const frame = editor.graph.createNode('FRAME', pageId, { name: 'F', width: 100, height: 100 })
    const inner = ['X', 'Y', 'Z'].map((name) =>
      editor.graph.createNode('RECTANGLE', frame.id, { name, width: 10, height: 10 })
    )
    editor.select([nodes[0]?.id ?? '', inner[0]?.id ?? ''])

    editor.bringToFront()
    expect(childNames(editor, pageId)).toEqual(['B', 'C', 'D', 'F', 'A'])
    expect(childNames(editor, frame.id)).toEqual(['Y', 'Z', 'X'])

    editor.undoAction()
    expect(childNames(editor, pageId)).toEqual(['A', 'B', 'C', 'D', 'F'])
    expect(childNames(editor, frame.id)).toEqual(['X', 'Y', 'Z'])
    expect(editor.undo.canUndo).toBe(false)
  })

  test('reorders an auto layout frame and lays it out again', () => {
    const editor = createEditor()
    const frame = editor.graph.createNode('FRAME', editor.state.currentPageId, {
      name: 'Row',
      layoutMode: 'HORIZONTAL',
      width: 300,
      height: 20
    })
    const [first, second] = ['A', 'B', 'C'].map((name) =>
      editor.graph.createNode('RECTANGLE', frame.id, { name, width: 10, height: 10 })
    )
    editor.runLayoutForNode(frame.id)
    const firstX = editor.graph.getNode(first?.id ?? '')?.x
    editor.select([second?.id ?? ''])

    editor.sendBackward()
    expect(childNames(editor, frame.id)).toEqual(['B', 'A', 'C'])
    expect(editor.graph.getNode(second?.id ?? '')?.x).toBe(firstX)
  })

  test('keeps the layers of an instance in its component’s order, as Figma does', async () => {
    const editor = createEditor()
    const pageId = editor.state.currentPageId
    const component = editor.graph.createNode('COMPONENT', pageId, { name: 'Card' })
    for (const name of ['A', 'B', 'C'])
      editor.graph.createNode('RECTANGLE', component.id, { name, width: 10, height: 10 })
    const instance = editor.graph.createInstance(component.id, pageId)
    if (!instance) throw new Error('No instance')
    const [instanceLayer] = editor.graph.getChildren(instance.id)
    editor.select([instanceLayer?.id ?? ''])
    const refusals: unknown[] = []
    editor.onEditorEvent('arrange:refused', (refusal) => refusals.push(refusal))

    editor.bringToFront()
    expect(childNames(editor, instance.id)).toEqual(['A', 'B', 'C'])
    expect(editor.undo.canUndo).toBe(false)
    // Front ends are told why, and which instance to open or detach.
    expect(refusals).toEqual([{ layerId: instanceLayer?.id, instanceId: instance.id }])
    expect(editor.arrangeRefusal(instanceLayer?.id ?? '')).toEqual({
      layerId: instanceLayer?.id ?? '',
      instanceId: instance.id
    })

    // The component's own layers reorder, and its instances follow.
    editor.select([editor.graph.getChildren(component.id)[0]?.id ?? ''])
    editor.bringToFront()
    await Promise.resolve()
    expect(childNames(editor, component.id)).toEqual(['B', 'C', 'A'])
    expect(childNames(editor, instance.id)).toEqual(['B', 'C', 'A'])
    expect(refusals).toHaveLength(1)
  })

  test('reorders a slot’s content as the instance’s own, undone in one step', () => {
    const editor = createEditor()
    const pageId = editor.state.currentPageId
    const card = editor.graph.createNode('COMPONENT', pageId, {
      name: 'Card',
      componentPropertyDefinitions: [
        { id: 'card:body', name: 'Body', type: 'SLOT', defaultValue: '' }
      ]
    })
    const body = editor.graph.createNode('FRAME', card.id, {
      name: 'Body',
      componentPropertyReferences: [{ propertyId: 'card:body', field: 'SLOT_CONTENT' }]
    })
    for (const name of ['One', 'Two'])
      editor.graph.createNode('RECTANGLE', body.id, { name, width: 10, height: 10 })
    const instance = editor.graph.createInstance(card.id, pageId)
    const slot = editor.graph.getChildren(instance?.id ?? '').find((child) => slotPropertyId(child))
    if (!slot) throw new Error('Missing slot')
    const [content] = editor.graph.getChildren(slot.id)
    expect(editor.arrangeRefusal(content?.id ?? '')).toBeNull()
    editor.select([content?.id ?? ''])

    editor.bringForward()
    expect(childNames(editor, slot.id)).toEqual(['Two', 'One'])
    expect(ownsSlotContent(editor.graph, slot)).toBe(true)

    editor.undoAction()
    const restored = editor.graph
      .getChildren(instance?.id ?? '')
      .find((child) => slotPropertyId(child))
    expect(childNames(editor, restored?.id ?? '')).toEqual(['One', 'Two'])
    expect(editor.undo.canUndo).toBe(false)
  })
})
