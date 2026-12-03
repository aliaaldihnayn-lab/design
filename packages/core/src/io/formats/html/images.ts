import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { rescaleNodeTree } from '@lawha/scene-graph/scaling'

import { createSVGNodes } from '#core/io/formats/svg/import'
import { isSVGMarkup } from '#core/io/formats/svg/metadata'

const decoder = new TextDecoder('utf-8', { fatal: false })

/** The SVG markup an image fill's bytes hold, or null for a raster image. */
function svgSource(graph: SceneGraph, node: SceneNode): string | null {
  const fill = node.fills.find((paint) => paint.type === 'IMAGE' && paint.imageHash)
  const bytes = fill?.imageHash ? graph.images.get(fill.imageHash) : undefined
  if (!bytes) return null
  // SVG is text: a raster format's binary header never reads as markup.
  const text = decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4 * 1024 * 1024)))
  return isSVGMarkup(text) ? text : null
}

/**
 * Draws each `<img>` whose source is an SVG as the vector layers it holds, inside the image's
 * box: a canvas decodes no SVG as an image, so such an image fill would draw nothing. The layers
 * keep the SVG's aspect ratio, centred, as an `<img>` shows it by default.
 */
export function vectorizeSVGImages(graph: SceneGraph): void {
  const replaced = new Set<string>()
  // Collected first: drawing an SVG adds layers to the graph being walked.
  const frames = Array.from(graph.nodes.values()).filter((node) => node.type === 'FRAME')
  for (const node of frames) {
    const source = svgSource(graph, node)
    if (!source) continue
    const drawn = createSVGNodes(graph, node.id, source, { name: node.name })
    if (!drawn || drawn.width <= 0 || drawn.height <= 0) continue
    graph.updateNode(drawn.id, { fills: [] })
    const scale = Math.min(node.width / drawn.width, node.height / drawn.height)
    if (Number.isFinite(scale) && scale > 0 && scale !== 1) rescaleNodeTree(graph, drawn.id, scale)
    const placed = graph.getNode(drawn.id)
    if (placed) {
      graph.updateNode(drawn.id, {
        x: (node.width - placed.width) / 2,
        y: (node.height - placed.height) / 2
      })
    }
    for (const paint of node.fills) if (paint.imageHash) replaced.add(paint.imageHash)
    graph.updateNode(node.id, {
      fills: node.fills.filter((paint) => paint.type !== 'IMAGE'),
      clipsContent: true
    })
  }
  // The markup is kept as layers now; bytes nothing else paints with would only weigh the file.
  for (const node of graph.nodes.values()) {
    for (const paint of node.fills) if (paint.imageHash) replaced.delete(paint.imageHash)
  }
  for (const hash of replaced) graph.images.delete(hash)
}
