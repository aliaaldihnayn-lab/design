import { expect, test } from 'bun:test'

import * as v from 'valibot'

import { FigmaAPI } from '@lawha/core/figma-api'
import { ALL_TOOLS } from '@lawha/core/tools'
import { SceneGraph } from '@lawha/scene-graph'

function findLayersTool() {
  const tool = ALL_TOOLS.find((item) => item.name === 'find_layers')
  if (!tool) throw new Error('Missing find_layers tool')
  return tool
}

function run(figma: FigmaAPI, args: Record<string, unknown>) {
  const tool = findLayersTool()
  return tool.execute(figma, v.parse(tool.input, args))
}

function document() {
  const graph = new SceneGraph()
  const figma = new FigmaAPI(graph)
  const pageId = figma.currentPage.id
  const card = graph.createNode('FRAME', pageId, { name: 'بطاقة' })
  const mixed = graph.createNode('TEXT', card.id, {
    name: 'Mixed',
    text: 'Hello عالم',
    fontFamily: 'Inter',
    styleRuns: [{ start: 6, length: 4, style: { fontFamily: 'Cairo' } }]
  })
  graph.createNode('TEXT', card.id, { name: 'Plain', text: 'Hi', fontFamily: 'Inter' })
  const other = graph.addPage('Second')
  const far = graph.createNode('TEXT', other.id, { name: 'Far', text: 'x', fontFamily: 'Cairo' })
  return { figma, mixed, far }
}

test('find_layers returns the ids of text using a font, even in one range', () => {
  const { figma, mixed } = document()
  expect(run(figma, { fonts: [{ family: 'Cairo' }], kinds: ['text'] })).toMatchObject({
    count: 1,
    ids: [mixed.id],
    truncated: false
  })
})

test('find_layers searches every page with scope document and lists facets', () => {
  const { figma, mixed, far } = document()
  const result = run(figma, { fonts: [{ family: 'Cairo' }], scope: 'document', facets: true })
  expect(result).toMatchObject({ count: 2, ids: [mixed.id, far.id] })
  expect(result).toHaveProperty('facets.fonts')
})

test('find_layers reports an invalid pattern and limits what it describes', () => {
  const { figma } = document()
  expect(run(figma, { name: '(', regex: true })).toHaveProperty('error')
  expect(run(figma, { kinds: ['text'], limit: 1 })).toMatchObject({ count: 2, truncated: true })
})

function selectSimilarTool() {
  const tool = ALL_TOOLS.find((item) => item.name === 'select_similar')
  if (!tool) throw new Error('Missing select_similar tool')
  return tool
}

test('select_similar selects every text like the selected one, at any depth, and skips hidden ones', () => {
  const graph = new SceneGraph()
  const figma = new FigmaAPI(graph)
  const pageId = figma.currentPage.id
  const card = graph.createNode('FRAME', pageId, { name: 'Card' })
  const title = graph.createNode('TEXT', card.id, {
    name: 'عنوان',
    text: 'مرحبا',
    fontFamily: 'Cairo'
  })
  const inner = graph.createNode('FRAME', card.id, { name: 'Inner' })
  const caption = graph.createNode('TEXT', inner.id, {
    name: 'Caption',
    text: 'x',
    fontFamily: 'Inter'
  })
  graph.createNode('TEXT', inner.id, { name: 'Hidden', text: 'x', visible: false })
  graph.createNode('RECTANGLE', card.id, { name: 'Box' })
  const titleNode = figma.getNodeById(title.id)
  if (!titleNode) throw new Error('Missing title')
  figma.currentPage.selection = [titleNode]

  const tool = selectSimilarTool()
  const result = tool.execute(figma, v.parse(tool.input, {}))
  expect(result).toMatchObject({ count: 2 })
  expect(figma.currentPage.selection.map((node) => node.id).toSorted()).toEqual(
    [title.id, caption.id].toSorted()
  )

  const listed = tool.execute(
    figma,
    v.parse(tool.input, { node_ids: [caption.id], criteria: ['font'], select: false })
  )
  expect(listed).toEqual({ count: 1, ids: [caption.id] })
  expect(figma.currentPage.selection).toHaveLength(2)

  figma.currentPage.selection = []
  expect(tool.execute(figma, v.parse(tool.input, {}))).toHaveProperty('error')
})
