import { describe, expect, setDefaultTimeout, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { expectDefined } from '#core-tests/helpers/assert'
import { FIXTURES } from '#core-tests/helpers/paths'

import { getCanvasKit } from '@lawha/core/canvaskit'
import { BUILTIN_IO_FORMATS, IORegistry } from '@lawha/core/io'
import { createCanvasKitRasterCodec, headlessRenderNodes } from '@lawha/core/io/formats/raster'
import { createSVGNodes } from '@lawha/core/io/formats/svg'
import { SceneGraph } from '@lawha/scene-graph'

import { simplifyImportedLayers } from '#core/io/formats/pdf/import/simplify'

setDefaultTimeout(120_000)

/** A page drawn from SVG, as the PDF importer draws each page, and its layers. */
function page(markup: string) {
  const graph = new SceneGraph()
  const pageId = graph.getPages()[0].id
  const root = expectDefined(createSVGNodes(graph, pageId, markup))
  return { graph, pageId, root }
}

function layerCount(graph: SceneGraph, id: string): number {
  return graph.getChildren(id).reduce((count, child) => count + 1 + layerCount(graph, child.id), 0)
}

function masks(graph: SceneGraph, id: string): number {
  return graph
    .getChildren(id)
    .reduce((count, child) => count + (child.isMask ? 1 : 0) + masks(graph, child.id), 0)
}

/** The largest difference of any channel of any pixel, out of 255. */
async function largestDifference(before: Uint8Array, after: Uint8Array): Promise<number> {
  const codec = createCanvasKitRasterCodec(await getCanvasKit())
  const left = expectDefined(codec.decode(before))
  const right = expectDefined(codec.decode(after))
  expect([right.width, right.height]).toEqual([left.width, left.height])
  let largest = 0
  for (let index = 0; index < left.data.length; index++) {
    largest = Math.max(largest, Math.abs(left.data[index] - right.data[index]))
  }
  return largest
}

/** Simplifies the page and says how many layers went, having checked it draws the same. */
async function simplifyUnchanged(markup: string) {
  const { graph, pageId, root } = page(markup)
  const render = () => headlessRenderNodes(graph, pageId, [root.id], { scale: 2 })
  const before = expectDefined(await render())
  const layers = layerCount(graph, root.id)
  const maskCount = masks(graph, root.id)
  simplifyImportedLayers(graph, root.id)
  const after = expectDefined(await render())
  // Compositing through a mask layer rounds a channel by a unit or two at most.
  expect(await largestDifference(before, after)).toBeLessThanOrEqual(2)
  return {
    graph,
    root,
    removed: layers - layerCount(graph, root.id),
    masksRemoved: maskCount - masks(graph, root.id)
  }
}

describe('simplifying imported PDF layers', () => {
  test('a rectangular clip around everything it holds goes, with its group', async () => {
    const { removed, masksRemoved } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><rect x="10" y="10" width="180" height="100"/></clipPath></defs>
        <g clip-path="url(#c)">
          <rect x="20" y="20" width="60" height="40" fill="#c8102e"/>
          <circle cx="140" cy="60" r="30" fill="#0a7"/>
        </g>
      </svg>`)
    expect(masksRemoved).toBe(1)
    // The clip group, its mask group and the mask's shape.
    expect(removed).toBeGreaterThanOrEqual(3)
  })

  test('a rounded clip goes when nothing reaches into its corners', async () => {
    const { masksRemoved } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><rect x="10" y="10" width="180" height="100" rx="16"/></clipPath></defs>
        <g clip-path="url(#c)"><rect x="40" y="10" width="120" height="100" fill="#123"/></g>
      </svg>`)
    expect(masksRemoved).toBe(1)
  })

  test('a rounded clip stays when a layer fills its corners', async () => {
    const { masksRemoved } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><rect x="10" y="10" width="180" height="100" rx="16"/></clipPath></defs>
        <g clip-path="url(#c)"><rect x="10" y="10" width="180" height="100" fill="#123"/></g>
      </svg>`)
    expect(masksRemoved).toBe(0)
  })

  test('a clip that cuts a layer stays', async () => {
    const { masksRemoved } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><rect x="10" y="10" width="100" height="100"/></clipPath></defs>
        <g clip-path="url(#c)"><circle cx="100" cy="60" r="40" fill="#0a7"/></g>
      </svg>`)
    expect(masksRemoved).toBe(0)
  })

  test('a clip of any other shape stays', async () => {
    const { masksRemoved } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><circle cx="100" cy="60" r="55"/></clipPath></defs>
        <g clip-path="url(#c)"><rect x="90" y="50" width="20" height="20" fill="#0a7"/></g>
      </svg>`)
    expect(masksRemoved).toBe(0)
  })

  test('a group around one layer goes; one that fades its layer stays', async () => {
    const { graph, root } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <g><g><rect x="20" y="20" width="60" height="40" fill="#c8102e"/></g></g>
        <g opacity="0.5"><rect x="100" y="20" width="60" height="40" fill="#123"/></g>
      </svg>`)
    const children = graph.getChildren(root.id)
    expect(children.map((child) => child.type)).toEqual(['VECTOR', 'GROUP'])
    expect(children[1].opacity).toBe(0.5)
  })

  test('a mask is never moved out of the group it masks', async () => {
    const { graph, root } = await simplifyUnchanged(`
      <svg xmlns="http://www.w3.org/2000/svg" width="200" height="120" viewBox="0 0 200 120">
        <defs><clipPath id="c"><circle cx="60" cy="60" r="40"/></clipPath></defs>
        <g clip-path="url(#c)"><rect x="10" y="10" width="120" height="100" fill="#0a7"/></g>
        <rect x="140" y="20" width="40" height="40" fill="#123"/>
      </svg>`)
    // The circle still masks only the green box, not the square beside it.
    const square = expectDefined(
      graph.getChildren(root.id).find((child) => child.type === 'VECTOR')
    )
    expect(square.parentId).toBe(root.id)
    expect(masks(graph, root.id)).toBe(1)
  })

  test('Chromium’s print opens without idle clips or groups around one layer', async () => {
    const io = new IORegistry(BUILTIN_IO_FORMATS)
    const data = new Uint8Array(await readFile(join(FIXTURES, 'pdf', 'chromium-card.pdf')))
    const graph = (await io.readDocument({ name: 'chromium-card.pdf', data })).graph
    const pageId = graph.getPages()[0].id
    for (const frame of graph.getChildren(pageId)) {
      // Every clip left cuts something: none is a rectangle around all it holds.
      for (const node of graph.getAllNodes()) {
        if (!node.isMask || !graph.isDescendant(node.id, frame.id)) continue
        const group = expectDefined(graph.getNode(expectDefined(node.parentId)))
        expect(group.childIds.length).toBeGreaterThan(1)
      }
      // No group wraps a single layer.
      for (const node of graph.getAllNodes()) {
        if (node.type !== 'GROUP' || node.isMask || !graph.isDescendant(node.id, frame.id)) continue
        if (node.opacity === 1) expect(node.childIds.length).toBeGreaterThan(1)
      }
    }
  })
})
