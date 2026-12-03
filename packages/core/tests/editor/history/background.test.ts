import { describe, expect, test } from 'bun:test'

import { createEditor } from '@lawha/core'

function setup() {
  const editor = createEditor()
  const pageId = editor.state.currentPageId
  const cards = [0, 1, 2].map((index) =>
    editor.graph.createNode('RECTANGLE', pageId, { name: `Card ${index}`, width: 100, height: 50 })
  )
  return { editor, pageId, cards }
}

/** A person's own edit between steps, recorded as the canvas records one. */
function personEdits(editor: ReturnType<typeof createEditor>, run: () => void) {
  editor.recordEdit({ label: 'Person' }, run)
}

describe('beginBackgroundEdit', () => {
  test('records its steps as one undo step, apart from edits made between them', () => {
    const { editor, pageId, cards } = setup()
    const edit = editor.beginBackgroundEdit({ label: 'Build' })

    edit.step(() => editor.graph.updateNode(cards[0].id, { x: 10 }))
    personEdits(editor, () => editor.graph.updateNode(cards[2].id, { name: 'Mine' }))
    edit.step(() => {
      editor.graph.updateNode(cards[1].id, { x: 20 })
      editor.graph.createNode('ELLIPSE', pageId, { name: 'Made' })
    })
    expect(edit.commit()).toBe(true)

    expect(editor.undo.undo()).toBe('Build')
    expect(editor.graph.getNode(cards[0].id)?.x).toBe(0)
    expect(editor.graph.getNode(cards[1].id)?.x).toBe(0)
    expect(editor.graph.getChildren(pageId).some((node) => node.name === 'Made')).toBe(false)
    // The person's edit is still theirs, and is the next undo step.
    expect(editor.graph.getNode(cards[2].id)?.name).toBe('Mine')
    expect(editor.undo.undo()).toBe('Person')
    expect(editor.graph.getNode(cards[2].id)?.name).toBe('Card 2')

    editor.undo.redo()
    expect(editor.undo.redo()).toBe('Build')
    expect(editor.graph.getNode(cards[0].id)?.x).toBe(10)
    expect(editor.graph.getNode(cards[1].id)?.x).toBe(20)
    expect(editor.graph.getChildren(pageId).some((node) => node.name === 'Made')).toBe(true)
  })

  test('undo leaves a field the person changed after a step as they left it', () => {
    const { editor, cards } = setup()
    const edit = editor.beginBackgroundEdit({ label: 'Build' })
    edit.step(() => editor.graph.updateNode(cards[0].id, { x: 10, y: 5 }))
    personEdits(editor, () => editor.graph.updateNode(cards[0].id, { x: 99 }))
    edit.commit()

    editor.undo.undo()
    // y was the build's alone and goes back; x is the person's latest value and stays.
    expect(editor.graph.getNode(cards[0].id)).toMatchObject({ x: 99, y: 0 })
  })

  test('rollback takes back every step and keeps what the person did meanwhile', () => {
    const { editor, pageId, cards } = setup()
    const before = editor.undo.undoDepth
    const edit = editor.beginBackgroundEdit({ label: 'Build' })
    edit.step(() => editor.graph.updateNode(cards[0].id, { x: 10 }))
    personEdits(editor, () => editor.graph.updateNode(cards[1].id, { name: 'Mine' }))
    edit.step(() => editor.graph.createNode('ELLIPSE', pageId, { name: 'Made' }))

    edit.rollback()
    expect(editor.graph.getNode(cards[0].id)?.x).toBe(0)
    expect(editor.graph.getChildren(pageId).some((node) => node.name === 'Made')).toBe(false)
    expect(editor.graph.getNode(cards[1].id)?.name).toBe('Mine')
    // Only the person's step was added; the rolled back edit left none.
    expect(editor.undo.undoDepth).toBe(before + 1)
    expect(() => edit.step(() => 0)).toThrow()
  })

  test('records variables and the steps of an awaited part', async () => {
    const { editor, cards } = setup()
    const edit = editor.beginBackgroundEdit({ label: 'Build' })
    const collection = edit.step(() => editor.graph.createCollection('Tokens'))
    await edit.stepAsync(async () => {
      await Promise.resolve()
      editor.graph.updateNode(cards[0].id, { opacity: 0.5 })
    })
    expect(edit.interleaved).toBe(false)
    edit.commit()

    editor.undo.undo()
    expect(editor.graph.variableCollections.has(collection.id)).toBe(false)
    expect(editor.graph.getNode(cards[0].id)?.opacity).toBe(1)
  })

  test('an edit that changed nothing leaves no step', () => {
    const { editor } = setup()
    const before = editor.undo.undoDepth
    const edit = editor.beginBackgroundEdit({ label: 'Build' })
    edit.step(() => editor.graph.getNode(editor.state.currentPageId))
    expect(edit.commit()).toBe(false)
    expect(editor.undo.undoDepth).toBe(before)
  })
})
