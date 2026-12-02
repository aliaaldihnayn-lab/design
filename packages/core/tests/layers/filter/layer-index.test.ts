import { describe, expect, test } from 'bun:test'

import { SceneGraph, type SceneNode } from '@lawha/scene-graph'
import { colorToFill } from '@lawha/scene-graph/color'
import { writeComments } from '@lawha/scene-graph/comments'
import { addStory, createUserStory } from '@lawha/scene-graph/stories'

import { setPluginData } from '#core/figma-api/plugin-data'
import {
  LayerFilterIndex,
  emptyLayerFilter,
  normalizeLayerName,
  type LayerFilter
} from '#core/layers/filter'
import { INTERACTIONS_KEY } from '#core/prototype/model'

const ALWAYS_AVAILABLE = { isFaceAvailable: () => true }

function filter(patch: Partial<LayerFilter>): LayerFilter {
  return { ...emptyLayerFilter(), ...patch }
}

function setup() {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0]?.id ?? ''
  const index = new LayerFilterIndex(graph, 'page', pageId, ALWAYS_AVAILABLE)
  const add = (type: SceneNode['type'], parentId: string, fields: Partial<SceneNode> = {}) =>
    graph.createNode(type, parentId, fields)
  return { graph, pageId, index, add }
}

function names(graph: SceneGraph, ids: readonly string[]) {
  return ids.map((id) => graph.getNode(id)?.name)
}

describe('layer kinds', () => {
  test('finds each type by its kind, and image, mask and slice beside it', () => {
    const { graph, pageId, index, add } = setup()
    const frame = add('FRAME', pageId, { name: 'Card' })
    add('TEXT', frame.id, { name: 'Title', text: 'Hi' })
    add('RECTANGLE', frame.id, {
      name: 'Photo',
      fills: [{ ...colorToFill('#000000'), type: 'IMAGE', imageHash: 'abc' }]
    })
    add('ELLIPSE', frame.id, { name: 'Mask', isMask: true })
    add('STAR', frame.id, { name: 'Star' })
    add('BOOLEAN_OPERATION', frame.id, { name: 'Union' })
    add('FRAME', pageId, { name: 'Slice 1', fills: [] })

    const by = (kinds: LayerFilter['kinds']) => names(graph, index.query(filter({ kinds })).matches)
    expect(by(['text'])).toEqual(['Title'])
    expect(by(['image'])).toEqual(['Photo'])
    expect(by(['mask'])).toEqual(['Mask'])
    expect(by(['polygon'])).toEqual(['Star'])
    expect(by(['vector'])).toEqual(['Union'])
    expect(by(['slice'])).toEqual(['Slice 1'])
    // OR within the category.
    expect(by(['text', 'mask']).toSorted()).toEqual(['Mask', 'Title'])
    expect(index.facets().kinds.rectangle).toBe(1)
  })
})

describe('fonts', () => {
  test('finds text where only some runs use the font, and lists faces with counts', () => {
    const { graph, pageId, index, add } = setup()
    add('TEXT', pageId, {
      name: 'Plain',
      text: 'Hello',
      fontFamily: 'Inter',
      fontWeight: 400
    })
    add('TEXT', pageId, {
      name: 'Mixed',
      text: 'Hello world',
      fontFamily: 'Inter',
      fontWeight: 400,
      styleRuns: [{ start: 6, length: 5, style: { fontFamily: 'Cairo', fontWeight: 700 } }]
    })
    add('TEXT', pageId, {
      name: 'All runs',
      text: 'abc',
      fontFamily: 'Inter',
      styleRuns: [{ start: 0, length: 3, style: { fontFamily: 'Cairo', fontWeight: 400 } }]
    })

    const cairo = index.query(filter({ fonts: [{ family: 'Cairo' }] })).matches
    expect(names(graph, cairo).toSorted()).toEqual(['All runs', 'Mixed'])
    const inter = index.query(filter({ fonts: [{ family: 'Inter' }] })).matches
    // A text whose runs cover all of it does not use its base face.
    expect(names(graph, inter).toSorted()).toEqual(['Mixed', 'Plain'])
    const bold = index.query(filter({ fonts: [{ family: 'Cairo', style: 'Bold' }] })).matches
    expect(names(graph, bold)).toEqual(['Mixed'])

    const facets = index.facets().fonts
    expect(facets.map((font) => [font.family, font.count])).toEqual([
      ['Cairo', 2],
      ['Inter', 2]
    ])
    expect(facets[0]?.faces.map((face) => [face.name, face.count])).toEqual([
      ['Bold', 1],
      ['Regular', 1]
    ])
  })

  test('marks faces that are not available as missing', () => {
    const { graph, pageId, add } = setup()
    add('TEXT', pageId, { text: 'x', fontFamily: 'Nowhere Sans' })
    add('TEXT', pageId, { text: 'y', fontFamily: 'Inter' })
    const index = new LayerFilterIndex(graph, 'page', pageId, {
      isFaceAvailable: (family) => family === 'Inter'
    })
    expect(index.facets().fonts.map((font) => [font.family, font.missing])).toEqual([
      ['Inter', false],
      ['Nowhere Sans', true]
    ])
  })

  test('scope document lists fonts on every page', () => {
    const { graph, pageId, index, add } = setup()
    add('TEXT', pageId, { text: 'x', fontFamily: 'Inter' })
    const other = graph.addPage('Second')
    const far = add('TEXT', other.id, { text: 'y', fontFamily: 'Cairo' })
    expect(index.facets().fonts.map((font) => font.family)).toEqual(['Inter'])
    index.setScope('document', pageId)
    expect(index.facets().fonts.map((font) => font.family)).toEqual(['Cairo', 'Inter'])
    const result = index.query(filter({ fonts: [{ family: 'Cairo' }] }))
    expect(result.matches).toEqual([far.id])
    expect(result.pages.get(far.id)).toBe(other.id)
  })
})

describe('appearance and state', () => {
  test('fill colours, strokes, effects, variables and styles', () => {
    const { graph, pageId, index, add } = setup()
    add('RECTANGLE', pageId, { name: 'Red', fills: [colorToFill('#ff0000')] })
    add('RECTANGLE', pageId, {
      name: 'Outlined',
      fills: [colorToFill('#00ff00')],
      strokes: [{ ...colorToFill('#000000'), weight: 1, align: 'INSIDE' }]
    })
    add('RECTANGLE', pageId, {
      name: 'Shadow',
      effects: [
        {
          type: 'DROP_SHADOW',
          color: { r: 0, g: 0, b: 0, a: 0.3 },
          offset: { x: 0, y: 2 },
          radius: 4,
          spread: 0,
          visible: true
        }
      ]
    })
    add('RECTANGLE', pageId, { name: 'Bound', boundVariables: { width: 'var-1' } })
    add('RECTANGLE', pageId, { name: 'Styled', fillStyleId: 'style-1' })

    const by = (patch: Partial<LayerFilter>) => names(graph, index.query(filter(patch)).matches)
    expect(by({ fills: ['#FF0000'] })).toEqual(['Red'])
    expect(by({ fills: ['ff0000'] })).toEqual(['Red'])
    expect(by({ appearance: ['stroke'] })).toEqual(['Outlined'])
    expect(by({ appearance: ['effects'] })).toEqual(['Shadow'])
    expect(by({ appearance: ['variable'] })).toEqual(['Bound'])
    expect(by({ styles: ['style-1'] })).toEqual(['Styled'])
    expect(index.facets().fills.map((fill) => fill.color)).toContain('#FF0000')
  })

  test('hidden and locked follow ancestors; interactions, stories, comments, recent edits', () => {
    const { graph, pageId, index, add } = setup()
    const hiddenFrame = add('FRAME', pageId, { name: 'Hidden frame', visible: false })
    const inner = add('TEXT', hiddenFrame.id, { name: 'Inside hidden', text: 'a' })
    const locked = add('RECTANGLE', pageId, { name: 'Locked', locked: true })
    const button = add('RECTANGLE', pageId, { name: 'Button' })
    setPluginData(
      graph,
      button,
      INTERACTIONS_KEY,
      JSON.stringify([{ trigger: { type: 'click' }, action: { type: 'back' } }])
    )
    const storied = add('FRAME', pageId, { name: 'Storied' })
    addStory(graph, storied.id, createUserStory({}))
    const commented = add('FRAME', pageId, { name: 'Commented' })
    writeComments(graph, [
      {
        id: 'c1',
        pageId,
        nodeId: commented.id,
        x: 0,
        y: 0,
        author: 'A',
        text: 'hi',
        createdAt: '',
        updatedAt: '',
        resolved: false,
        replies: []
      }
    ])
    index.update(graph.rootId)

    const by = (states: LayerFilter['states']) =>
      names(graph, index.query(filter({ states }), { now: 1000 }).matches).toSorted()
    expect(by(['hidden'])).toEqual(['Hidden frame', 'Inside hidden'])
    expect(by(['locked'])).toEqual(['Locked'])
    expect(by(['interactions'])).toEqual(['Button'])
    expect(by(['stories'])).toEqual(['Storied'])
    expect(by(['comments'])).toEqual(['Commented'])
    index.markEdited(locked.id, 900)
    index.markEdited(inner.id, -10 * 60 * 1000)
    expect(by(['recent'])).toEqual(['Locked'])
  })
})

describe('combinations and results', () => {
  test('ANDs categories, ORs inside one, and keeps unmatched ancestors as context', () => {
    const { pageId, index, add } = setup()
    const card = add('FRAME', pageId, { name: 'Card' })
    const title = add('TEXT', card.id, { name: 'Title', text: 'Hi', fontFamily: 'Cairo' })
    add('TEXT', card.id, { name: 'Body', text: 'Hi', fontFamily: 'Inter' })
    add('RECTANGLE', card.id, { name: 'Title bar' })

    const result = index.query(filter({ name: 'title', kinds: ['text'] }))
    expect(result.matches).toEqual([title.id])
    expect([...result.context]).toEqual([card.id])
    expect(
      index.query(filter({ kinds: ['text'], fonts: [{ family: 'Cairo' }, { family: 'Inter' }] }))
        .matches.length
    ).toBe(2)
    expect(
      index.query(filter({ kinds: ['rectangle'], fonts: [{ family: 'Cairo' }] })).matches
    ).toEqual([])
  })

  test('finds text inside nested instances', () => {
    const { graph, pageId, index, add } = setup()
    const inner = add('COMPONENT', pageId, { name: 'Label' })
    add('TEXT', inner.id, { name: 'Text', text: 'ok', fontFamily: 'Cairo' })
    const outer = add('COMPONENT', pageId, { name: 'Button' })
    graph.createInstance(inner.id, outer.id)
    const placed = graph.createInstance(outer.id, pageId)
    const result = index.query(filter({ fonts: [{ family: 'Cairo' }] }))
    // The component's own text, the one in Button's nested instance, and the placed copy's.
    expect(result.matches).toHaveLength(3)
    expect(result.context.has(placed?.id ?? '')).toBe(true)
  })

  test('matches names in Arabic regardless of diacritics, and by regular expression', () => {
    const { graph, pageId, index, add } = setup()
    add('FRAME', pageId, { name: 'زرّ الإرسال' })
    add('FRAME', pageId, { name: 'Header 2' })
    expect(normalizeLayerName('إعلانٌ')).toBe('اعلان')
    expect(names(graph, index.query(filter({ name: 'زر الارسال' })).matches)).toEqual(['زرّ الإرسال'])
    expect(
      names(graph, index.query(filter({ name: '^header \\d$', regex: true })).matches)
    ).toEqual(['Header 2'])
    const broken = index.query(filter({ name: '(', regex: true }))
    expect(broken.matches).toEqual([])
    expect(broken.nameError).not.toBeNull()
  })

  test('updates incrementally after edits', () => {
    const { graph, pageId, index, add } = setup()
    const text = add('TEXT', pageId, { name: 'T', text: 'x', fontFamily: 'Inter' })
    expect(index.query(filter({ fonts: [{ family: 'Cairo' }] })).matches).toEqual([])
    graph.updateNode(text.id, { fontFamily: 'Cairo' })
    // Without being told, the index keeps what it read.
    expect(index.query(filter({ fonts: [{ family: 'Cairo' }] })).matches).toEqual([])
    index.update(text.id)
    expect(index.query(filter({ fonts: [{ family: 'Cairo' }] })).matches).toEqual([text.id])
    graph.deleteNode(text.id)
    index.remove(text.id)
    expect(index.query(filter({ fonts: [{ family: 'Cairo' }] })).matches).toEqual([])
  })

  test('an empty filter matches nothing and needs no walk', () => {
    const { index } = setup()
    expect(index.query(emptyLayerFilter()).matches).toEqual([])
  })
})
