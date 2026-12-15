import { afterAll, describe, expect, test } from 'bun:test'

import { expectDefined } from '#core-tests/helpers/assert'

import { SkiaRenderer } from '@lawha/core/canvas'
import { initCanvasKit } from '@lawha/core/io/formats/raster'
import { SceneGraph } from '@lawha/scene-graph'

const WIDTH = 200
const HEIGHT = 120
const ck = await initCanvasKit()
const surface = expectDefined(ck.MakeSurface(WIDTH, HEIGHT), 'surface')
const renderer = new SkiaRenderer(ck, surface)
afterAll(() => renderer.destroy())

const solid = (r: number, g: number, b: number) => [
  { type: 'SOLID' as const, color: { r, g, b, a: 1 }, opacity: 1, visible: true }
]

/** A printed page: a clipping frame of many shapes, one of them a square to drag. */
function page() {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  const frame = graph.createNode('FRAME', pageId, {
    width: 180,
    height: 100,
    x: 10,
    y: 10,
    clipsContent: true,
    fills: solid(1, 1, 1)
  })
  for (let index = 0; index < 40; index++) {
    graph.createNode('ELLIPSE', frame.id, {
      x: (index % 10) * 18,
      y: Math.floor(index / 10) * 25,
      width: 14,
      height: 14,
      fills: solid(index / 40, 0.5, 1 - index / 40)
    })
  }
  const square = graph.createNode('RECTANGLE', frame.id, {
    x: 20,
    y: 20,
    width: 30,
    height: 30,
    fills: solid(1, 0, 0)
  })
  return { graph, pageId, frame, square }
}

function pixels(): Uint8Array {
  const image = surface.makeImageSnapshot()
  try {
    return expectDefined(
      image.readPixels(0, 0, {
        width: WIDTH,
        height: HEIGHT,
        alphaType: ck.AlphaType.Unpremul,
        colorType: ck.ColorType.RGBA_8888,
        colorSpace: ck.ColorSpace.SRGB
      })
    ) as Uint8Array
  } finally {
    image.delete()
  }
}

/** The canvas after a frame of the scene layer, or of the whole canvas drawn in full. */
function drawn(
  graph: SceneGraph,
  pageId: string,
  movingIds: ReadonlySet<string>,
  layer: 'scene' | 'full'
): Uint8Array {
  renderer.pageId = pageId
  renderer.viewportWidth = WIDTH
  renderer.viewportHeight = HEIGHT
  renderer.panX = 0
  renderer.panY = 0
  renderer.zoom = 1
  renderer.dpr = 1
  renderer.pageColor = { r: 0.9, g: 0.9, b: 0.9, a: 1 }
  renderer.showRulers = false
  renderer.render(graph, new Set(), { movingIds }, 1, layer)
  return pixels()
}

/**
 * The largest difference of a channel inside the page's frame, out of 255: a canvas drawn in
 * full also draws the frame's name above it.
 */
function largestDifference(a: Uint8Array, b: Uint8Array): number {
  let largest = 0
  for (let y = 12; y < 108; y++) {
    for (let index = y * WIDTH * 4; index < (y + 1) * WIDTH * 4; index++) {
      largest = Math.max(largest, Math.abs(a[index] - b[index]))
    }
  }
  return largest
}

describe('the frames of a drag', () => {
  test('draw what the page draws, from one drawing of it', () => {
    const { graph, pageId, square } = page()
    const moving = new Set([square.id])
    const before = renderer.movePreview.framesDrawn
    for (const [x, y] of [
      [30, 25],
      [60, 40],
      [140, 60]
    ]) {
      graph.updateNodePositionPreview(square.id, x, y)
      const preview = drawn(graph, pageId, moving, 'scene')
      const full = drawn(graph, pageId, moving, 'full')
      expect(largestDifference(preview, full)).toBeLessThanOrEqual(1)
    }
    expect(renderer.movePreview.framesDrawn - before).toBe(3)
  })

  test('draw the page in full when another layer changes', () => {
    const { graph, pageId, frame, square } = page()
    const moving = new Set([square.id])
    graph.updateNodePositionPreview(square.id, 30, 25)
    drawn(graph, pageId, moving, 'scene')
    const other = expectDefined(graph.getChildren(frame.id)[0])
    graph.updateNode(other.id, { fills: solid(0, 1, 0) })
    renderer.movePreview.noteChange(other.id)
    graph.updateNodePositionPreview(square.id, 60, 40)
    expect(
      largestDifference(drawn(graph, pageId, moving, 'scene'), drawn(graph, pageId, moving, 'full'))
    ).toBeLessThanOrEqual(1)
  })

  test('keep a page child under the page children drawn after it', () => {
    const graph = new SceneGraph()
    const pageId = graph.getPages()[0].id
    const square = graph.createNode('RECTANGLE', pageId, {
      x: 10,
      y: 10,
      width: 30,
      height: 30,
      fills: solid(1, 0, 0)
    })
    graph.createNode('RECTANGLE', pageId, {
      x: 100,
      y: 10,
      width: 60,
      height: 60,
      fills: solid(0, 0, 1)
    })
    const moving = new Set([square.id])
    const drawnBefore = renderer.movePreview.framesDrawn
    graph.updateNodePositionPreview(square.id, 20, 20)
    drawn(graph, pageId, moving, 'scene')
    // Under the blue square, which the page draws after it, and half out of it.
    graph.updateNodePositionPreview(square.id, 85, 20)
    const frame = drawn(graph, pageId, moving, 'scene')
    expect(renderer.movePreview.framesDrawn).toBe(drawnBefore + 2)
    const at = (x: number) =>
      Array.from(frame.slice((WIDTH * 30 + x) * 4, (WIDTH * 30 + x) * 4 + 3))
    expect(at(110)).toEqual([0, 0, 255])
    expect(at(90)).toEqual([255, 0, 0])
  })

  test('draw a nested layer in full once it moves under a layer drawn after it', () => {
    const graph = new SceneGraph()
    const pageId = graph.getPages()[0].id
    const group = graph.createNode('GROUP', pageId, { width: 160, height: 70 })
    const square = graph.createNode('RECTANGLE', group.id, {
      x: 10,
      y: 10,
      width: 30,
      height: 30,
      fills: solid(1, 0, 0)
    })
    graph.createNode('RECTANGLE', group.id, {
      x: 100,
      y: 10,
      width: 60,
      height: 60,
      fills: solid(0, 0, 1)
    })
    const moving = new Set([square.id])
    graph.updateNodePositionPreview(square.id, 20, 20)
    const drawnBefore = renderer.movePreview.framesDrawn
    drawn(graph, pageId, moving, 'scene')
    expect(renderer.movePreview.framesDrawn).toBe(drawnBefore + 1)
    graph.updateNodePositionPreview(square.id, 110, 20)
    const frame = drawn(graph, pageId, moving, 'scene')
    expect(renderer.movePreview.framesDrawn).toBe(drawnBefore + 1)
    const at = (WIDTH * 30 + 120) * 4
    expect(Array.from(frame.slice(at, at + 3))).toEqual([0, 0, 255])
  })
})
