import { describe, expect, test } from 'bun:test'

import { SceneGraph } from '@lawha/scene-graph'

import { renderNodesToSVG, renderNodesToSVGSliced } from '#core/io/formats/svg'

const solid = (r: number, g: number, b: number) => [
  { type: 'SOLID' as const, color: { r, g, b, a: 1 }, opacity: 1, visible: true }
]

function page(withMask: boolean) {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  const ids: string[] = []
  for (let index = 0; index < 40; index++) {
    const frame = graph.createNode('FRAME', pageId, {
      x: index * 30,
      width: 24,
      height: 24,
      fills: solid(index / 40, 0.5, 0.2),
      effects: [
        {
          type: 'DROP_SHADOW',
          color: { r: 0, g: 0, b: 0, a: 0.2 },
          offset: { x: 0, y: 2 },
          radius: 4,
          spread: 0,
          visible: true
        }
      ]
    })
    graph.createNode('ELLIPSE', frame.id, { width: 10, height: 10, fills: solid(1, 0, 0) })
    ids.push(frame.id)
  }
  if (withMask) {
    const mask = graph.createNode('RECTANGLE', pageId, { width: 600, height: 24, isMask: true })
    ids.splice(5, 0, mask.id)
  }
  return { graph, pageId, ids }
}

describe('renderNodesToSVGSliced', () => {
  for (const withMask of [false, true]) {
    test(`draws what the one-go export draws${withMask ? ', masks included' : ''}`, async () => {
      const { graph, pageId, ids } = page(withMask)
      let pauses = 0
      const sliced = await renderNodesToSVGSliced(graph, pageId, ids, {
        // No budget, so every layer after the first pauses first.
        budgetMs: 0,
        pause: async () => {
          pauses++
          await new Promise((resolve) => {
            setTimeout(resolve, 15)
          })
        }
      })
      expect(sliced).toBe(renderNodesToSVG(graph, pageId, ids))
      if (!withMask) expect(pauses).toBeGreaterThan(0)
    })
  }

  test('stops with the signal’s reason once cancelled', async () => {
    const { graph, pageId, ids } = page(false)
    const controller = new AbortController()
    const run = renderNodesToSVGSliced(graph, pageId, ids, {
      signal: controller.signal,
      budgetMs: 0,
      pause: async () => {
        controller.abort(new Error('stopped'))
        await new Promise((resolve) => {
          setTimeout(resolve, 15)
        })
      }
    })
    await expect(run).rejects.toThrow('stopped')
  })
})
