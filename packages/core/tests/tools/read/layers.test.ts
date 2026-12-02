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
