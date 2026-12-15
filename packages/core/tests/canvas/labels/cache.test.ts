import { expect, spyOn, test } from 'bun:test'

import { SceneGraph } from '@lawha/scene-graph'
import { withIcon } from '@lawha/scene-graph/icons'

import { LabelCache } from '#core/canvas/labels/cache'

test('icons on the page go untitled, while frames beside them keep their names', () => {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  const frame = graph.createNode('FRAME', pageId, { name: 'Card', width: 200, height: 100 })
  const icon = graph.createNode('FRAME', pageId, { name: 'cat', x: 300, width: 24, height: 24 })
  graph.updateNode(icon.id, { pluginData: withIcon(icon, { name: 'mdi:cat' }) })

  const cache = new LabelCache()
  cache.update(graph, pageId, 1)

  expect(cache.getAllFrames().map(({ nodeId }) => nodeId)).toEqual([frame.id])
})

test('a drag moves the labels it previews without walking the page again', () => {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  const frame = graph.createNode('FRAME', pageId, { name: 'Card', width: 200, height: 100 })
  for (let index = 0; index < 50; index++) {
    graph.createNode('RECTANGLE', frame.id, { x: index, width: 4, height: 4 })
  }
  const cache = new LabelCache()
  cache.update(graph, pageId, 1)

  const visited = spyOn(graph, 'getNode')
  graph.updateNodePositionPreview(frame.id, 40, 30)
  cache.update(graph, pageId, 1)

  expect(cache.getAllFrames()).toEqual([{ nodeId: frame.id, absX: 40, absY: 30 }])
  // The labelled frame is looked up, not the fifty layers inside it.
  expect(visited.mock.calls.length).toBeLessThan(10)
  visited.mockRestore()
})
