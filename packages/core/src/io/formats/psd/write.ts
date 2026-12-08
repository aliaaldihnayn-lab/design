import { writePsdUint8Array, type Layer } from 'ag-psd'
import type { CanvasKit } from 'canvaskit-wasm'

import type { SceneGraph } from '@lawha/scene-graph'
import { computeGraphVisualBounds } from '@lawha/scene-graph/geometry'

import { getCanvasKit } from '#core/canvaskit'
import { createCanvasKitRasterCodec } from '#core/io/formats/raster'

import { preparePSDRuntime } from './runtime'

/** Renders layers to PNG at 1x; null when nothing draws. */
export type PSDRasterizer = (nodeIds: string[]) => Promise<Uint8Array | null>

export interface PSDWriteInput {
  graph: SceneGraph
  /** The frame, or other layer, that becomes the Photoshop canvas. */
  rootId: string
  rasterize: PSDRasterizer
  canvasKit?: CanvasKit
}

interface Pixels {
  width: number
  height: number
  data: Uint8Array | Uint8ClampedArray
}

/**
 * `width` by `height` pixels of `source` from (`left`, `top`) in it; what lies outside the
 * source stays transparent.
 */
function cropPixels(
  source: Pixels,
  left: number,
  top: number,
  width: number,
  height: number
): Pixels {
  if (left === 0 && top === 0 && source.width === width && source.height === height) return source
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    const sourceY = y + top
    if (sourceY < 0 || sourceY >= source.height) continue
    const from = Math.max(0, left)
    const to = Math.min(source.width, left + width)
    if (to <= from) continue
    const start = (sourceY * source.width + from) * 4
    data.set(source.data.subarray(start, start + (to - from) * 4), (y * width + from - left) * 4)
  }
  return { width, height, data }
}

/**
 * A layered `.psd`: the root is the canvas and each of its direct children one Photoshop layer,
 * rendered at its place with its name, visibility and opacity, plus the flattened composite so
 * any viewer shows the whole design. Text and vectors arrive as pixels, as in Figma's PSD export.
 */
export async function writePSDDocument(input: PSDWriteInput): Promise<Uint8Array> {
  preparePSDRuntime()
  const { graph, rootId } = input
  const root = graph.getNode(rootId)
  if (!root) throw new Error('Nothing to export')
  const ck = input.canvasKit ?? (await getCanvasKit())
  const codec = createCanvasKitRasterCodec(ck)
  const width = Math.max(1, Math.round(root.width))
  const height = Math.max(1, Math.round(root.height))
  const origin = graph.getAbsoluteBounds(rootId)

  const decode = (png: Uint8Array | null) => (png ? codec.decode(png) : null)
  // The render covers all the root draws, layers past its box and shadows included; the
  // Photoshop canvas is the root's own box, as the frame shows it, so the composite is cut to it.
  const rendered = decode(await input.rasterize([rootId]))
  const renderedBounds = computeGraphVisualBounds(graph, [rootId])
  const composite =
    rendered && renderedBounds
      ? cropPixels(
          rendered,
          Math.round(origin.x - renderedBounds.minX),
          Math.round(origin.y - renderedBounds.minY),
          width,
          height
        )
      : null

  const layers: Layer[] = []
  for (const id of root.childIds) {
    const node = graph.getNode(id)
    if (!node) continue
    // Opacity and visibility belong to the Photoshop layer, so render the layer at full opacity.
    const restore = { opacity: node.opacity, visible: node.visible }
    graph.updateNode(id, { opacity: 1, visible: true })
    let pixels: ReturnType<typeof decode> = null
    // A render starts where what the layer draws starts, shadows and turned corners included,
    // which need not be around its box evenly.
    let drawn: ReturnType<typeof computeGraphVisualBounds> = null
    try {
      pixels = decode(await input.rasterize([id]))
      drawn = computeGraphVisualBounds(graph, [id])
    } finally {
      graph.updateNode(id, restore)
    }
    if (!pixels || !drawn) continue
    const left = Math.round(drawn.minX - origin.x)
    const top = Math.round(drawn.minY - origin.y)
    layers.push({
      name: node.name,
      left,
      top,
      right: left + pixels.width,
      bottom: top + pixels.height,
      hidden: !node.visible,
      opacity: node.opacity,
      imageData: {
        width: pixels.width,
        height: pixels.height,
        data: new Uint8ClampedArray(pixels.data)
      }
    })
  }

  return writePsdUint8Array(
    {
      width,
      height,
      children: layers,
      ...(composite
        ? {
            imageData: {
              width: composite.width,
              height: composite.height,
              data: new Uint8ClampedArray(composite.data)
            }
          }
        : {})
    },
    { generateThumbnail: false, noBackground: true }
  )
}
