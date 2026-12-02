import { expect, test } from 'bun:test'

import { SceneGraph } from '@lawha/scene-graph'
import { colorToFill } from '@lawha/scene-graph/color'

import { LayerFilterIndex, emptyLayerFilter } from '#core/layers/filter'

const FAMILIES = ['Inter', 'Cairo', 'Roboto', 'Noto Kufi Arabic']
const COLORS = ['#FF0000', '#00AA00', '#0000FF', '#222222']

/** 200 cards of 50 layers: 10,200 layers with text in four families and four fill colours. */
function generatedDocument() {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0]?.id ?? ''
  for (let card = 0; card < 200; card++) {
    const frame = graph.createNode('FRAME', pageId, { name: `Card ${card}` })
    for (let item = 0; item < 50; item++) {
      const n = card * 50 + item
      if (item % 2 === 0) {
        graph.createNode('TEXT', frame.id, {
          name: `بطاقة ${n}`,
          text: 'Hello مرحبا',
          fontFamily: FAMILIES[n % FAMILIES.length],
          styleRuns:
            n % 5 === 0
              ? [{ start: 6, length: 5, style: { fontFamily: 'Cairo', fontWeight: 700 } }]
              : []
        })
      } else {
        graph.createNode('RECTANGLE', frame.id, {
          name: `Shape ${n}`,
          fills: [colorToFill(COLORS[n % COLORS.length] ?? '#000000')]
        })
      }
    }
  }
  return { graph, pageId }
}

function timed<T>(run: () => T): { value: T; ms: number } {
  const start = performance.now()
  const value = run()
  return { value, ms: performance.now() - start }
}

test('filters a 10k-layer page quickly and updates incrementally', () => {
  const { graph, pageId } = generatedDocument()
  const index = new LayerFilterIndex(graph, 'page', pageId, { isFaceAvailable: () => true })
  const fontFilter = {
    ...emptyLayerFilter(),
    fonts: [{ family: 'Cairo' }],
    kinds: ['text' as const]
  }

  const first = timed(() => index.query(fontFilter))
  const facets = timed(() => index.facets())
  const again = timed(() => index.query(fontFilter))
  const byName = timed(() => index.query({ ...emptyLayerFilter(), name: 'بطاقة 1234' }))

  const someText = first.value.matches[0] ?? ''
  graph.updateNode(someText, { fontFamily: 'Inter', styleRuns: [] })
  const incremental = timed(() => {
    index.update(someText)
    return index.query(fontFilter)
  })

  console.debug(
    `10k layers: first query ${first.ms.toFixed(1)} ms, facets ${facets.ms.toFixed(1)} ms, ` +
      `cached query ${again.ms.toFixed(1)} ms, name query ${byName.ms.toFixed(1)} ms, ` +
      `edit + query ${incremental.ms.toFixed(1)} ms`
  )

  expect(facets.value.total).toBe(10_200)
  expect(first.value.matches.length).toBe(1000)
  expect(incremental.value.matches.length).toBeLessThan(first.value.matches.length)
  expect(byName.value.matches.length).toBe(1)
  // Generous bounds for a shared CI machine; the cached walk is what typing repeats.
  expect(first.ms).toBeLessThan(2000)
  expect(again.ms).toBeLessThan(150)
  expect(incremental.ms).toBeLessThan(150)
})
