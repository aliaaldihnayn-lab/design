import { describe, expect, test } from 'bun:test'

import { createEditor } from '@lawha/core'

describe('replacing a font across the document', () => {
  test('loads the new family in each weight, sets it on every page, and undoes in one step', async () => {
    const loads: string[] = []
    const editor = createEditor({
      loadFont: async (family, style) => {
        loads.push(`${family}|${style}`)
        return null
      }
    })
    const first = editor.state.currentPageId
    const second = editor.graph.addPage('Second').id
    const a = editor.graph.createNode('TEXT', first, { text: 'a', fontFamily: 'Helvetica Neue LT' })
    const b = editor.graph.createNode('TEXT', second, {
      text: 'b',
      fontFamily: 'Helvetica Neue LT',
      fontWeight: 700,
      italic: true
    })

    const result = await editor.replaceFont({ from: 'Helvetica Neue LT', to: 'Arimo' })

    expect(result.nodeIds.toSorted()).toEqual([a.id, b.id].toSorted())
    expect(loads.toSorted()).toEqual(['Arimo|Bold Italic', 'Arimo|Regular'])
    expect(editor.graph.getNode(a.id)?.fontFamily).toBe('Arimo')
    expect(editor.graph.getNode(b.id)?.fontFamily).toBe('Arimo')
    editor.undoAction()
    expect(editor.graph.getNode(a.id)?.fontFamily).toBe('Helvetica Neue LT')
    expect(editor.graph.getNode(b.id)?.fontFamily).toBe('Helvetica Neue LT')
  })
})
