import { afterAll, describe, expect, test } from 'bun:test'

import { expectDefined } from '#core-tests/helpers/assert'

import { SkiaRenderer } from '@lawha/core/canvas'
import { initCanvasKit } from '@lawha/core/io/formats/raster'
import { SceneGraph, type SceneNode } from '@lawha/scene-graph'

const WIDTH = 160
const HEIGHT = 80
const ck = await initCanvasKit()
const surface = expectDefined(ck.MakeSurface(WIDTH, HEIGHT), 'surface')
const renderer = new SkiaRenderer(ck, surface)
afterAll(() => renderer.destroy())

const solid = (r: number, g: number, b: number) => [
  { type: 'SOLID' as const, color: { r, g, b, a: 1 }, opacity: 1, visible: true }
]

/** A white 60px frame at the origin holding a red square, which `move` places in the frame. */
function frameWithSquare(frame: Partial<SceneNode> = {}) {
  const graph = new SceneGraph()
  const page = graph.getPages()[0].id
  const outer = graph.createNode('FRAME', page, {
    width: 60,
    height: 60,
    clipsContent: true,
    fills: solid(1, 1, 1),
    ...frame
  })
  const square = graph.createNode('RECTANGLE', outer.id, {
    x: 10,
    y: 10,
    width: 20,
    height: 20,
    fills: solid(1, 0, 0)
  })
  return { graph, page, frame: outer, square }
}

/** The colour the canvas shows at a point after drawing the page with these moving layers. */
function drawnAt(
  graph: SceneGraph,
  page: string,
  movingIds: ReadonlySet<string>,
  x: number,
  y: number
): number[] {
  renderer.pageId = page
  renderer.viewportWidth = WIDTH
  renderer.viewportHeight = HEIGHT
  renderer.panX = 0
  renderer.panY = 0
  renderer.zoom = 1
  renderer.dpr = 1
  renderer.pageColor = { r: 0, g: 0, b: 0, a: 1 }
  renderer.render(graph, new Set(), { movingIds }, -1, 'scene')
  const image = surface.makeImageSnapshot()
  try {
    const pixels = expectDefined(
      image.readPixels(x, y, {
        width: 1,
        height: 1,
        alphaType: ck.AlphaType.Unpremul,
        colorType: ck.ColorType.RGBA_8888,
        colorSpace: ck.ColorSpace.SRGB
      })
    )
    return Array.from(pixels.slice(0, 3))
  } finally {
    image.delete()
  }
}

const RED = [255, 0, 0]

describe('a layer a drag moves out of its frame', () => {
  test('is cut by the frame while it is not moving', () => {
    const { graph, page, square } = frameWithSquare()
    graph.updateNodePositionPreview(square.id, 100, 10)
    expect(drawnAt(graph, page, new Set(), 110, 20)).not.toEqual(RED)
  })

  test('draws out of the frame while it moves', () => {
    const { graph, page, square } = frameWithSquare()
    graph.updateNodePositionPreview(square.id, 100, 10)
    expect(drawnAt(graph, page, new Set([square.id]), 110, 20)).toEqual(RED)
    // And no longer at its old place.
    expect(drawnAt(graph, page, new Set([square.id]), 20, 20)).toEqual([255, 255, 255])
  })

  test('draws over the layers above it', () => {
    const { graph, page, frame, square } = frameWithSquare()
    graph.createNode('RECTANGLE', frame.id, {
      x: 0,
      y: 0,
      width: 60,
      height: 60,
      fills: solid(0, 0, 1)
    })
    expect(drawnAt(graph, page, new Set(), 20, 20)).toEqual([0, 0, 255])
    expect(drawnAt(graph, page, new Set([square.id]), 20, 20)).toEqual(RED)
  })

  test('keeps its place under a turned frame', () => {
    // A frame turned half a turn about its centre puts the square's box at 30..50.
    const { graph, page, square } = frameWithSquare({ rotation: 180 })
    expect(drawnAt(graph, page, new Set([square.id]), 40, 40)).toEqual(RED)
    expect(drawnAt(graph, page, new Set([square.id]), 20, 20)).toEqual([255, 255, 255])
  })

  test('draws once with its moving parent, not apart from it', () => {
    const { graph, page, frame, square } = frameWithSquare()
    graph.updateNodePositionPreview(frame.id, 80, 0)
    expect(drawnAt(graph, page, new Set([frame.id, square.id]), 100, 20)).toEqual(RED)
  })
})

describe('a lifted layer keeps how its frames composite', () => {
  test("through the frame's opacity", () => {
    const { graph, page, square } = frameWithSquare({ opacity: 0.5 })
    graph.updateNodePositionPreview(square.id, 100, 10)
    const [red, green, blue] = drawnAt(graph, page, new Set([square.id]), 110, 20)
    // Half of the red over the black page.
    expect(red).toBeGreaterThan(110)
    expect(red).toBeLessThan(145)
    expect([green, blue]).toEqual([0, 0])
  })

  test("through the frame's blend mode", () => {
    const { graph, page, square } = frameWithSquare({ blendMode: 'MULTIPLY' })
    // Green under where the square is dragged: red multiplied over green is black.
    graph.createNode('RECTANGLE', page, {
      x: 90,
      y: 0,
      width: 60,
      height: 60,
      fills: solid(0, 1, 0)
    })
    graph.updateNodePositionPreview(square.id, 100, 10)
    expect(drawnAt(graph, page, new Set([square.id]), 110, 20)).toEqual([0, 0, 0])
    expect(drawnAt(graph, page, new Set([square.id]), 140, 50)).toEqual([0, 255, 0])
  })
})
