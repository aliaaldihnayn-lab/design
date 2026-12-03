import { describe, expect, test } from 'bun:test'

import { createEditor } from '@lawha/core'

function setup() {
  const editor = createEditor()
  const pageId = editor.graph.getPages()[0]?.id ?? ''
  const add = editor.graph.createNode.bind(editor.graph)
  const names = () =>
    [...editor.state.selectedIds].map((id) => editor.graph.getNode(id)?.name).toSorted()
  return { editor, pageId, add, names }
}

describe('select similar', () => {
  test('a text selects every text on the page and nothing else', () => {
    const { editor, pageId, add, names } = setup()
    const frame = add('FRAME', pageId, { name: 'Card' })
    const title = add('TEXT', frame.id, { name: 'Title', text: 'عنوان' })
    add('TEXT', frame.id, { name: 'Body', text: 'Body' })
    add('RECTANGLE', frame.id, { name: 'Box' })
    add('TEXT', pageId, { name: 'Loose', text: 'x' })
    editor.select([title.id])
    expect(editor.similarCriteria()).toEqual(['type'])
    expect(editor.selectSimilar()).toBe(3)
    expect(names()).toEqual(['Body', 'Loose', 'Title'])
  })

  test('instances select instances of the same main component', () => {
    const { editor, pageId, add, names } = setup()
    const main = add('COMPONENT', pageId, { name: 'Button' })
    const other = add('COMPONENT', pageId, { name: 'Chip' })
    const a = add('INSTANCE', pageId, { name: 'A', componentId: main.id })
    add('INSTANCE', pageId, { name: 'B', componentId: main.id })
    add('INSTANCE', pageId, { name: 'C', componentId: other.id })
    editor.select([a.id])
    expect(editor.similarCriteria()).toEqual(['type', 'component'])
    editor.selectSimilar()
    expect(names()).toEqual(['A', 'B'])
  })

  test('the scope setting keeps the search in the parent frame', () => {
    const { editor, pageId, add, names } = setup()
    const left = add('FRAME', pageId, { name: 'Left' })
    const title = add('TEXT', left.id, { name: 'Left title', text: 'a' })
    add('TEXT', left.id, { name: 'Left body', text: 'a' })
    const right = add('FRAME', pageId, { name: 'Right' })
    add('TEXT', right.id, { name: 'Right title', text: 'a' })
    editor.setSelectSimilarScope('parent')
    editor.select([title.id])
    editor.selectSimilar(['type'])
    expect(names()).toEqual(['Left body', 'Left title'])
  })

  test('commands that cannot apply say so, and nothing matching keeps the selection', () => {
    const { editor, pageId, add } = setup()
    const box = add('RECTANGLE', pageId, { name: 'Box' })
    editor.select([box.id])
    expect(editor.canSelectSimilar('font')).toBe(false)
    expect(editor.canSelectSimilar('fill')).toBe(true)
    expect(editor.selectSimilar(['name', 'component'])).toBe(1)
    expect([...editor.state.selectedIds]).toEqual([box.id])
    editor.clearSelection()
    expect(editor.canSelectSimilar()).toBe(false)
    expect(editor.selectSimilar()).toBe(0)
  })

  test('a filtered marquee follows the setting and the selection', () => {
    const { editor, pageId, add } = setup()
    const frame = add('FRAME', pageId, { name: 'Card', x: 0, y: 0, width: 200, height: 200 })
    add('RECTANGLE', frame.id, { name: 'Bg', x: 0, y: 0, width: 200, height: 200 })
    const text = add('TEXT', frame.id, {
      name: 'T',
      text: 'a',
      x: 20,
      y: 20,
      width: 40,
      height: 20
    })
    expect(editor.prepareFilteredMarquee()).toBeNull()
    editor.select([text.id])
    const same = editor.prepareFilteredMarquee('same')
    expect(same?.kind).toBe('text')
    expect(same?.pick({ x: 0, y: 0, width: 100, height: 100 })).toEqual([text.id])
    editor.setMarqueeSelectOnly('shapes')
    expect(editor.state.selectSimilar.only).toBe('shapes')
    expect(editor.prepareFilteredMarquee()?.candidates).toBe(1)
  })
})
