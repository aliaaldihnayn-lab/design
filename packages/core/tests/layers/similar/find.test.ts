import { describe, expect, test } from 'bun:test'

import { SceneGraph, type SceneNode } from '@lawha/scene-graph'
import { colorToFill } from '@lawha/scene-graph/color'
import type { Rect } from '@lawha/scene-graph/primitives'

import { LayerFilterIndex } from '#core/layers/filter'
import {
  criterionApplies,
  findSimilarLayers,
  prepareAreaSelection,
  readTemplates,
  selectOnlyMatcher,
  type SimilarCriterion
} from '#core/layers/similar'

function setup() {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0]?.id ?? ''
  const add = (type: SceneNode['type'], parentId: string, fields: Partial<SceneNode> = {}) =>
    graph.createNode(type, parentId, fields)
  const index = () => new LayerFilterIndex(graph, 'page', pageId, { isFaceAvailable: () => true })
  const similar = (
    template: SceneNode | SceneNode[],
    criteria: SimilarCriterion[],
    options: {
      scope?: 'page' | 'parent'
      area?: Rect
    } = {}
  ) =>
    findSimilarLayers(
      graph,
      [template].flat().map((node) => node.id),
      criteria,
      { pageId, ...options },
      index()
    )
      .map((id) => graph.getNode(id)?.name)
      .toSorted()
  return { graph, pageId, add, index, similar }
}

describe('select same', () => {
  test('same type finds every text at any depth and nothing else', () => {
    const { pageId, add, similar } = setup()
    const card = add('FRAME', pageId, { name: 'Card' })
    const title = add('TEXT', card.id, { name: 'Title', text: 'Hi' })
    const inner = add('FRAME', card.id, { name: 'Inner' })
    add('TEXT', inner.id, { name: 'Caption', text: 'مرحبا' })
    add('RECTANGLE', inner.id, { name: 'Box' })
    add('TEXT', pageId, { name: 'Loose', text: 'x' })
    expect(similar(title, ['type'])).toEqual(['Caption', 'Loose', 'Title'])
  })

  test('leaves out hidden and locked layers and what they hold', () => {
    const { pageId, add, similar } = setup()
    const title = add('TEXT', pageId, { name: 'Title', text: 'a' })
    add('TEXT', pageId, { name: 'Hidden', text: 'a', visible: false })
    add('TEXT', pageId, { name: 'Locked', text: 'a', locked: true })
    const lockedFrame = add('FRAME', pageId, { name: 'Locked frame', locked: true })
    add('TEXT', lockedFrame.id, { name: 'In locked', text: 'a' })
    const hiddenFrame = add('FRAME', pageId, { name: 'Hidden frame', visible: false })
    add('TEXT', hiddenFrame.id, { name: 'In hidden', text: 'a' })
    expect(similar(title, ['type'])).toEqual(['Title'])
  })

  test('an image is matched as an image, whatever shape holds it', () => {
    const { pageId, add, similar } = setup()
    const image = { ...colorToFill('#000000'), type: 'IMAGE' as const, imageHash: 'a' }
    const photo = add('RECTANGLE', pageId, { name: 'Photo', fills: [image] })
    add('ELLIPSE', pageId, { name: 'Avatar', fills: [image] })
    add('RECTANGLE', pageId, { name: 'Plain' })
    expect(similar(photo, ['type'])).toEqual(['Avatar', 'Photo'])
  })

  test('fonts compare by family, face, and size, with Arabic text alike', () => {
    const { pageId, add, similar } = setup()
    const heading = add('TEXT', pageId, {
      name: 'Heading',
      text: 'عنوان',
      fontFamily: 'Cairo',
      fontWeight: 700,
      fontSize: 24
    })
    add('TEXT', pageId, {
      name: 'Body',
      text: 'نص',
      fontFamily: 'Cairo',
      fontWeight: 400,
      fontSize: 16
    })
    add('TEXT', pageId, {
      name: 'Big Inter',
      text: 'x',
      fontFamily: 'Inter',
      fontWeight: 700,
      fontSize: 24
    })
    add('TEXT', pageId, {
      name: 'Mixed',
      text: 'Hello عالم',
      fontFamily: 'Inter',
      fontSize: 12,
      styleRuns: [{ start: 6, length: 4, style: { fontFamily: 'Cairo', fontWeight: 700 } }]
    })
    add('RECTANGLE', pageId, { name: 'Shape' })
    expect(similar(heading, ['font'])).toEqual(['Body', 'Heading', 'Mixed'])
    expect(similar(heading, ['font-face'])).toEqual(['Heading', 'Mixed'])
    expect(similar(heading, ['font', 'font-size'])).toEqual(['Heading'])
    expect(similar(heading, ['font-size'])).toEqual(['Big Inter', 'Heading'])
  })

  test('fill and stroke compare colours, and no stroke matches no stroke', () => {
    const { pageId, add, similar } = setup()
    const red = add('RECTANGLE', pageId, { name: 'Red', fills: [colorToFill('#FF0000')] })
    add('ELLIPSE', pageId, { name: 'Red dot', fills: [colorToFill('#ff0000')] })
    add('TEXT', pageId, { name: 'Red text', text: 'a', fills: [colorToFill('#FF0000')] })
    add('RECTANGLE', pageId, { name: 'Blue', fills: [colorToFill('#0000FF')] })
    expect(similar(red, ['fill'])).toEqual(['Red', 'Red dot', 'Red text'])
    expect(similar(red, ['type', 'fill'])).toEqual(['Red'])

    const stroke = { ...colorToFill('#00FF00'), weight: 2, align: 'CENTER' as const }
    const outlined = add('RECTANGLE', pageId, { name: 'Outlined', strokes: [stroke] })
    add('RECTANGLE', pageId, { name: 'Outlined too', strokes: [stroke] })
    add('RECTANGLE', pageId, { name: 'Thicker', strokes: [{ ...stroke, weight: 4 }] })
    expect(similar(outlined, ['stroke'])).toEqual(['Outlined', 'Outlined too'])
    expect(similar(red, ['type', 'stroke'])).toEqual(['Blue', 'Red'])
  })

  test('styles, instances, and names', () => {
    const { graph, pageId, add, similar } = setup()
    const a = add('TEXT', pageId, { name: 'A', text: 'a', textStyleId: 'style:h1' })
    add('TEXT', pageId, {
      name: 'B',
      text: 'bb',
      styleRuns: [{ start: 0, length: 1, style: { textStyleId: 'style:h1' } }]
    })
    add('TEXT', pageId, { name: 'C', text: 'c' })
    expect(similar(a, ['text-style'])).toEqual(['A', 'B'])

    const shadow = add('RECTANGLE', pageId, { name: 'Shadow', effectStyleId: 'style:e' })
    add('FRAME', pageId, { name: 'Shadow frame', effectStyleId: 'style:e' })
    expect(similar(shadow, ['effect-style'])).toEqual(['Shadow', 'Shadow frame'])

    const button = add('COMPONENT', pageId, { name: 'Button' })
    const other = add('COMPONENT', pageId, { name: 'Other' })
    const first = add('INSTANCE', pageId, { name: 'Buy', componentId: button.id })
    add('INSTANCE', pageId, { name: 'Sell', componentId: button.id })
    add('INSTANCE', pageId, { name: 'Else', componentId: other.id })
    expect(similar(first, ['component'])).toEqual(['Buy', 'Sell'])
    // From the main component: its instances.
    expect(similar(button, ['component'])).toEqual(['Buy', 'Sell'])

    add('RECTANGLE', pageId, { name: 'إعلان' })
    const ad = add('ELLIPSE', pageId, { name: 'اعلان' })
    expect(similar(ad, ['name'])).toEqual(['إعلان', 'اعلان'])

    const index = new LayerFilterIndex(graph, 'page', pageId)
    const [shape] = readTemplates(graph, [shadow.id], index)
    expect(shape && criterionApplies(shape, 'font')).toBe(false)
    expect(shape && criterionApplies(shape, 'effect-style')).toBe(true)
  })

  test('several templates each match by all their criteria', () => {
    const { pageId, add, similar } = setup()
    const redText = add('TEXT', pageId, {
      name: 'Red text',
      text: 'a',
      fills: [colorToFill('#F00')]
    })
    const blueBox = add('RECTANGLE', pageId, { name: 'Blue box', fills: [colorToFill('#00F')] })
    add('TEXT', pageId, { name: 'Red text 2', text: 'a', fills: [colorToFill('#F00')] })
    add('RECTANGLE', pageId, { name: 'Blue box 2', fills: [colorToFill('#00F')] })
    add('RECTANGLE', pageId, { name: 'Red box', fills: [colorToFill('#F00')] })
    add('TEXT', pageId, { name: 'Blue text', text: 'a', fills: [colorToFill('#00F')] })
    expect(similar([redText, blueBox], ['type', 'fill'])).toEqual([
      'Blue box',
      'Blue box 2',
      'Red text',
      'Red text 2'
    ])
  })

  test('the parent scope looks only inside the frame around the selection', () => {
    const { pageId, add, similar } = setup()
    const left = add('FRAME', pageId, { name: 'Left' })
    const group = add('GROUP', left.id, { name: 'Group' })
    const title = add('TEXT', group.id, { name: 'Left title', text: 'a' })
    add('TEXT', left.id, { name: 'Left body', text: 'a' })
    const right = add('FRAME', pageId, { name: 'Right' })
    add('TEXT', right.id, { name: 'Right title', text: 'a' })
    add('TEXT', pageId, { name: 'Page text', text: 'a' })
    expect(similar(title, ['type'], { scope: 'parent' })).toEqual(['Left body', 'Left title'])
    // On the page itself the parent is the page.
    const loose = add('TEXT', pageId, { name: 'Loose', text: 'a' })
    expect(similar(loose, ['type'], { scope: 'parent' })).toHaveLength(5)
  })

  test('an area keeps the layers it touches by their drawn, rotated outline', () => {
    const { pageId, add, similar } = setup()
    const inside = add('TEXT', pageId, {
      name: 'Inside',
      text: 'a',
      x: 10,
      y: 10,
      width: 20,
      height: 10
    })
    add('TEXT', pageId, { name: 'Far', text: 'a', x: 500, y: 500, width: 20, height: 10 })
    // A 100×10 bar turned 45° about its centre (50, 5): its axis-aligned bounds reach the top
    // right corner (85, -30), its drawn outline does not.
    add('TEXT', pageId, {
      name: 'Rotated',
      text: 'a',
      x: 0,
      y: 0,
      width: 100,
      height: 10,
      rotation: 45
    })
    expect(similar(inside, ['type'], { area: { x: 70, y: -30, width: 15, height: 10 } })).toEqual(
      []
    )
    expect(similar(inside, ['type'], { area: { x: 45, y: 0, width: 10, height: 10 } })).toEqual([
      'Rotated'
    ])
    expect(similar(inside, ['type'], { area: { x: 0, y: 0, width: 40, height: 40 } })).toEqual([
      'Inside',
      'Rotated'
    ])
  })
})

describe('filtered marquee', () => {
  test('picks only text inside overlapping shapes and frames, at any depth', () => {
    const { graph, pageId, add, index } = setup()
    const card = add('FRAME', pageId, { name: 'Card', x: 0, y: 0, width: 300, height: 300 })
    add('RECTANGLE', card.id, { name: 'Background', x: 0, y: 0, width: 300, height: 300 })
    const nested = add('FRAME', card.id, { name: 'Nested', x: 20, y: 20, width: 200, height: 200 })
    const title = add('TEXT', nested.id, {
      name: 'Title',
      text: 'عنوان',
      x: 10,
      y: 10,
      width: 80,
      height: 20
    })
    add('TEXT', card.id, { name: 'Footer', text: 'x', x: 10, y: 260, width: 80, height: 20 })
    add('TEXT', card.id, {
      name: 'Hidden',
      text: 'x',
      x: 10,
      y: 10,
      width: 80,
      height: 20,
      visible: false
    })

    const templates = readTemplates(graph, [title.id], index())
    const test = selectOnlyMatcher('same', templates)
    if (!test) throw new Error('A text selection gives a test')
    const area = prepareAreaSelection(graph, pageId, test, index())
    expect(area.candidates).toBe(2)
    const names = (rect: Rect) => area.pick(rect).map((id) => graph.getNode(id)?.name)
    expect(names({ x: 0, y: 0, width: 150, height: 100 })).toEqual(['Title'])
    expect(names({ x: 0, y: 0, width: 300, height: 300 }).toSorted()).toEqual(['Footer', 'Title'])

    const shapes = selectOnlyMatcher('shapes', [])
    if (!shapes) throw new Error('Shapes gives a test')
    expect(
      prepareAreaSelection(graph, pageId, shapes)
        .pick({ x: 0, y: 0, width: 50, height: 50 })
        .map((id) => graph.getNode(id)?.name)
    ).toEqual(['Background'])
    expect(selectOnlyMatcher('all', [])).toBeNull()
    expect(selectOnlyMatcher('same', [])).toBeNull()
  })

  test('stays fast on a large page', () => {
    const graph = new SceneGraph()
    const pageId = graph.getPages()[0]?.id ?? ''
    for (let card = 0; card < 200; card++) {
      const frame = graph.createNode('FRAME', pageId, { x: card * 400, width: 300, height: 300 })
      for (let item = 0; item < 50; item++) {
        graph.createNode(item % 2 ? 'TEXT' : 'RECTANGLE', frame.id, {
          text: 'a',
          x: item * 5,
          y: item * 5,
          width: 20,
          height: 20
        })
      }
    }
    const test = selectOnlyMatcher('text', [])
    if (!test) throw new Error('Text gives a test')
    const started = performance.now()
    const area = prepareAreaSelection(graph, pageId, test)
    for (let step = 0; step < 60; step++) area.pick({ x: 0, y: 0, width: step * 1000, height: 300 })
    expect(area.candidates).toBe(5000)
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
