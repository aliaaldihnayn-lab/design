import { afterAll, beforeAll, expect, test } from 'bun:test'

import { expectDefined } from '#core-tests/helpers/assert'

import { SkiaRenderer } from '@lawha/core/canvas'
import { initCanvasKit } from '@lawha/core/io/formats/raster'
import { SceneGraph } from '@lawha/scene-graph'

const ck = await initCanvasKit()
const renderer = new SkiaRenderer(ck, expectDefined(ck.MakeSurface(8, 8), 'surface'))

beforeAll(() => renderer.loadFonts())
afterAll(() => renderer.destroy())

test('a text whose fonts arrive is drawn again in the tiles that held it', () => {
  // A text with fonts on their way draws nothing; its box keeps its size when they arrive, so
  // nothing but the settled fonts tells the tiles to draw it.
  expect(renderer.tiledScene.hasPendingWork()).toBe(false)
  const settled = expectDefined(renderer.onFontResolutionSettled, 'settlement callback')
  settled({ key: 'coverage', state: 'loaded' }, ['1:2'])
  expect(renderer.tiledScene.hasPendingWork()).toBe(true)
})

test('texts waiting on the same fallback font are all drawn when it arrives', () => {
  // Arabic is outside the default face, so its fallback is fetched; the second text needs the
  // same fetch the first one started and must be told when it settles too.
  const graph = new SceneGraph()
  const page = expectDefined(graph.getPages()[0], 'page')
  const first = graph.createNode('TEXT', page.id, { text: 'الدهون', width: 200, height: 30 })
  const second = graph.createNode('TEXT', page.id, { text: 'الدهون', width: 200, height: 30 })
  const readings = [first, second].map((node) => renderer.nodeFontReadiness(node))
  if (readings[0] !== 'pending') return // The fallback is already loaded in this process.
  expect(readings).toEqual(['pending', 'pending'])
  expect(renderer.textFonts.pending.has(first.id)).toBe(true)
  expect(renderer.textFonts.pending.has(second.id)).toBe(true)
})
