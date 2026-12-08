import * as v from 'valibot'

import { SceneGraph, type Fill, type SceneNode } from '@lawha/scene-graph'

import type { SkiaRenderer } from '#core/canvas/renderer'
import { buildVectorFrame } from '#core/editor/vectorize'
import { measuringRenderer } from '#core/figma-api/measure'
import { renderNodesToImage } from '#core/io/formats/raster'
import { defineTool } from '#core/tools/schema'
import {
  svgToVectorPaths,
  traceImageOffThread,
  tracePixelsFromImage,
  tracePresetSettings,
  TRACE_PRESETS,
  traceToSVG,
  type TraceOptions
} from '#core/vector/vectorize'

/** How finely each detail level reads the image: its longest side, and how close paths stay. */
export const TRACE_DETAIL = {
  low: { maxSide: 256, tolerance: 1.5, noise: 16 },
  medium: { maxSide: 512, tolerance: 1, noise: 8 },
  high: { maxSide: 1024, tolerance: 0.6, noise: 4 }
} as const

export type TraceDetail = keyof typeof TRACE_DETAIL

/** The image fill of a layer that is only an image, as the vectorize command takes it. */
export function traceableImageFill(node: SceneNode): Fill | null {
  if (node.type !== 'RECTANGLE' || node.childIds.length > 0 || node.fills.length !== 1) return null
  const fill = node.fills[0]
  return fill.type === 'IMAGE' && fill.imageHash ? fill : null
}

/** The longest side, in pixels, of the image a trace reads a layer's picture from. */
const MAX_PLACED_SIDE = 4096

/**
 * A layer's image as the layer shows it, unflipped and unturned, as PNG bytes the shape of the
 * layer: filled, fitted, cropped, tiled, or stretched by its fill, at about the image's own
 * resolution. A trace of it lines up with the layer's box, which the image's own bytes only do
 * when the fill stretches them. Null when the image cannot be drawn.
 */
export function placedImageBytes(
  renderer: SkiaRenderer,
  node: SceneNode,
  fill: Fill,
  bytes: Uint8Array
): Uint8Array | null {
  const { ck } = renderer
  if (!fill.imageHash || node.width <= 0 || node.height <= 0) return null
  const image = ck.MakeImageFromEncoded(bytes)
  if (!image) return null
  const density = Math.max(image.width() / node.width, image.height() / node.height)
  image.delete()
  const scale = Math.min(density, MAX_PLACED_SIDE / Math.max(node.width, node.height))
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  graph.images.set(fill.imageHash, bytes)
  const layer = graph.createNode('RECTANGLE', pageId, {
    width: node.width,
    height: node.height,
    fills: [{ ...fill, opacity: 1, visible: true }]
  })
  return renderNodesToImage(ck, renderer, graph, pageId, [layer.id], {
    scale,
    format: 'PNG',
    trimTransparent: false
  })
}

/** The trace settings for a detail level, with the colour count and any noise given. */
export function traceSettings(detail: TraceDetail, colors: number, noise?: number) {
  const level = TRACE_DETAIL[detail]
  const options: Partial<TraceOptions> = {
    colors,
    tolerance: level.tolerance,
    noise: noise ?? level.noise
  }
  return { maxSide: level.maxSide, options }
}

export const imageTrace = defineTool({
  name: 'image_trace',
  description:
    "Trace an image layer into editable vector shapes on this device, as Illustrator's Image Trace: the image is reduced to a few colours, specks are absorbed, and each colour's areas become smooth paths stacked largest first, in a frame that replaces the image. No network or API key is used.",
  execution: { kind: 'async', mutation: 'document', task: true },
  input: v.strictObject({
    id: v.pipe(v.string(), v.description('A rectangle whose only fill is an image')),
    colors: v.optional(
      v.pipe(
        v.number(),
        v.integer(),
        v.minValue(2),
        v.maxValue(32),
        v.description('Colours, 2–32 (8 unless a preset sets them)')
      )
    ),
    detail: v.optional(v.picklist(['low', 'medium', 'high']), 'medium'),
    preset: v.optional(
      v.pipe(
        v.picklist(TRACE_PRESETS),
        v.description(
          'An Illustrator Image Trace preset; it sets the detail, and the line-art and sketch presets trace in black and white at threshold'
        )
      )
    ),
    threshold: v.optional(
      v.pipe(
        v.number(),
        v.minValue(0),
        v.maxValue(255),
        v.description('Black and white at this luminance, 0–255, for line-art and sketch')
      )
    ),
    noise: v.optional(
      v.pipe(
        v.number(),
        v.integer(),
        v.minValue(0),
        v.maxValue(500),
        v.description('Patches smaller than this many pixels are absorbed')
      )
    )
  }),
  execute: async (figma, { id, colors, detail, preset, threshold, noise }, run) => {
    const node = figma.graph.getNode(id)
    if (!node) return { error: `Node ${id} not found` }
    const fill = traceableImageFill(node)
    if (!fill?.imageHash) return { error: `${node.name} is not an image layer` }
    const bytes = figma.graph.images.get(fill.imageHash)
    if (!bytes) return { error: 'Image data is missing for this layer' }
    const renderer = measuringRenderer(figma)
    if (!renderer) return { error: 'Image Trace needs CanvasKit to decode the image' }
    const { maxSide, options } = preset
      ? tracePresetSettings(preset, { colors, threshold })
      : traceSettings(detail, colors ?? 8, noise)
    if (preset && noise !== undefined) options.noise = noise
    const placed = placedImageBytes(renderer, node, fill, bytes)
    if (!placed) return { error: 'The image could not be decoded' }
    run.progress({ step: 'decoding', fraction: null })
    const pixels = tracePixelsFromImage(renderer.ck, placed, maxSide)
    if (!pixels) return { error: 'The image could not be decoded' }
    // The trace itself needs no document, so it runs in a worker while the person works.
    run.progress({ step: 'tracing', fraction: null })
    const traced = await traceImageOffThread(pixels, options, run.signal)
    const vectorized = svgToVectorPaths(traceToSVG(traced), {
      width: node.width,
      height: node.height
    })
    if (!vectorized?.paths.length) return { error: 'The trace found no shapes' }
    run.progress({ step: 'placing', fraction: 0.9 })
    // The layer may have changed or gone while the trace ran: it is replaced only as it was.
    const current = figma.graph.getNode(id)
    if (!current || traceableImageFill(current)?.imageHash !== fill.imageHash)
      return { error: `${node.name} changed while it was being traced; nothing was replaced` }
    const frameId = run.step(() => {
      const built = buildVectorFrame(figma.graph, current, vectorized)
      if (built) figma.graph.deleteNode(current.id)
      return built
    })
    if (!frameId) return { error: 'Could not replace this image with vector layers' }
    return {
      id: frameId,
      colors: traced.layers.length,
      paths: figma.graph.getNode(frameId)?.childIds.length ?? 0
    }
  }
})
