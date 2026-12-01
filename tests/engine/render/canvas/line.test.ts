import { beforeAll, describe, expect, test } from 'bun:test'

import { SkiaRenderer } from '@lawha/core/canvas'
import { renderNodesToImage } from '@lawha/core/io/formats/raster'
import { SceneGraph } from '@lawha/scene-graph'

import { initCanvasKit } from '#cli/headless'

import { expectDefined } from '#tests/helpers/assert'

let ck: Awaited<ReturnType<typeof initCanvasKit>>

beforeAll(async () => {
  ck = await initCanvasKit()
})

describe('line rendering', () => {
  test('rotates lines around their transform origin', async () => {
    const graph = new SceneGraph()
    const page = graph.getPages()[0]
    const frame = graph.createNode('FRAME', page.id, {
      width: 40,
      height: 40
    })
    graph.createNode('LINE', frame.id, {
      x: 10,
      y: 8,
      width: 24,
      height: 0,
      rotation: 90,
      strokes: [
        {
          type: 'SOLID',
          color: { r: 0, g: 0, b: 0, a: 1 },
          weight: 1,
          opacity: 1,
          visible: true,
          align: 'CENTER'
        }
      ]
    })

    const surface = expectDefined(ck.MakeSurface(1, 1), 'surface')
    const renderer = new SkiaRenderer(ck, surface)

    try {
      const png = expectDefined(
        renderNodesToImage(ck, renderer, graph, page.id, [frame.id], {
          scale: 1,
          format: 'PNG'
        }),
        'line png'
      )
      const image = expectDefined(ck.MakeImageFromEncoded(png), 'line image')
      const pixels = expectDefined(
        image.readPixels(0, 0, {
          width: image.width(),
          height: image.height(),
          colorType: ck.ColorType.RGBA_8888,
          alphaType: ck.AlphaType.Unpremul,
          colorSpace: ck.ColorSpace.SRGB
        }),
        'line pixels'
      )
      const width = image.width()
      const alphaAt = (x: number, y: number) => pixels[(y * width + x) * 4 + 3]

      // The frame exports at its own size from its own corner, so image pixels are canvas pixels:
      // the line turns about its start at (10, 8) and runs down to (10, 32), not about its middle.
      expect([image.width(), image.height()]).toEqual([40, 40])
      expect(alphaAt(10, 30)).toBeGreaterThan(0)
      expect(alphaAt(10, 31)).toBeGreaterThan(0)
      expect(alphaAt(10, 4)).toBe(0)
      expect(alphaAt(10, 35)).toBe(0)
      expect(alphaAt(22, 30)).toBe(0)
      expect(alphaAt(22, 31)).toBe(0)

      image.delete()
    } finally {
      surface.delete()
    }
  })
})
