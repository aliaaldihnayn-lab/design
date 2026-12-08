import { describe, expect, test } from 'bun:test'

import { getNodeOrThrow } from '#core-tests/helpers/assert'
import { toUint8Array } from 'js-base64'

import { IORegistry, penFormat } from '@lawha/core/io'
import { SceneGraph, type SceneNode } from '@lawha/scene-graph'
import { computeImageHash } from '@lawha/scene-graph/images'

// A 2 × 1 PNG.
const PNG = toUint8Array(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADElEQVR4nGP8zwACAAYIAQFazwZIAAAAAElFTkSuQmCC'
)

const io = new IORegistry([penFormat])

async function roundTrip(graph: SceneGraph): Promise<SceneGraph> {
  const written = await io.writeDocument('pen', graph)
  expect(written.extension).toBe('pen')
  const data =
    typeof written.data === 'string' ? new TextEncoder().encode(written.data) : written.data
  const read = await io.readDocument({ name: 'round-trip.pen', data })
  expect(read.sourceFormat).toBe('pen')
  return read.graph
}

function byName(graph: SceneGraph, name: string): SceneNode {
  const node = [...graph.getAllNodes()].find(
    (candidate) => candidate.type !== 'CANVAS' && candidate.name === name
  )
  return getNodeOrThrow(graph, node?.id ?? name)
}

function solid(r: number, g: number, b: number, a = 1) {
  return { type: 'SOLID' as const, color: { r, g, b, a }, opacity: a, visible: true }
}

describe('.pen writing', () => {
  test('frames, shapes, text, and auto layout come back as they were written', async () => {
    const graph = new SceneGraph()
    const page = graph.getPages()[0]
    const card = graph.createNode('FRAME', page.id, {
      name: 'Card',
      x: 40,
      y: 60,
      width: 320,
      height: 200,
      fills: [solid(1, 1, 1)],
      cornerRadius: 12,
      clipsContent: true
    })
    graph.createNode('RECTANGLE', card.id, {
      name: 'Badge',
      x: 16,
      y: 24,
      width: 80,
      height: 32,
      fills: [solid(0.2, 0.4, 0.8)],
      strokes: [{ ...solid(0, 0, 0), weight: 2, align: 'INSIDE' }],
      effects: [
        {
          type: 'DROP_SHADOW',
          color: { r: 0, g: 0, b: 0, a: 0.25 },
          offset: { x: 0, y: 4 },
          radius: 8,
          spread: 0,
          visible: true,
          blendMode: 'NORMAL'
        }
      ]
    })
    graph.createNode('ELLIPSE', card.id, {
      name: 'Dot',
      x: 200,
      y: 30,
      width: 40,
      height: 40,
      fills: [solid(1, 0, 0, 0.5)]
    })
    const row = graph.createNode('FRAME', card.id, {
      name: 'Row',
      x: 16,
      y: 120,
      width: 280,
      height: 40,
      layoutMode: 'HORIZONTAL',
      itemSpacing: 8,
      paddingTop: 4,
      paddingRight: 4,
      paddingBottom: 4,
      paddingLeft: 4,
      counterAxisAlign: 'CENTER',
      fills: []
    })
    graph.createNode('TEXT', row.id, {
      name: 'Title',
      text: 'مرحبا Hello',
      fontFamily: 'Inter',
      fontSize: 18,
      fontWeight: 700,
      textAutoResize: 'WIDTH_AND_HEIGHT',
      fills: [solid(0.1, 0.1, 0.1)]
    })

    const read = await roundTrip(graph)
    const readCard = byName(read, 'Card')
    expect(readCard).toMatchObject({ type: 'FRAME', x: 40, y: 60, width: 320, height: 200 })
    expect(readCard.cornerRadius).toBe(12)
    expect(readCard.clipsContent).toBe(true)
    expect(readCard.layoutMode).toBe('NONE')

    const badge = byName(read, 'Badge')
    expect(badge).toMatchObject({ type: 'RECTANGLE', x: 16, y: 24, width: 80, height: 32 })
    expect(badge.fills[0]?.color.b).toBeCloseTo(0.8, 2)
    expect(badge.strokes[0]).toMatchObject({ weight: 2, align: 'INSIDE' })
    expect(badge.effects[0]).toMatchObject({ type: 'DROP_SHADOW', radius: 8 })

    const dot = byName(read, 'Dot')
    expect(dot.type).toBe('ELLIPSE')
    expect(dot.fills[0]?.opacity).toBeCloseTo(0.5, 2)

    const readRow = byName(read, 'Row')
    expect(readRow).toMatchObject({ layoutMode: 'HORIZONTAL', itemSpacing: 8, paddingLeft: 4 })
    expect(readRow.counterAxisAlign).toBe('CENTER')

    const title = byName(read, 'Title')
    expect(title).toMatchObject({
      type: 'TEXT',
      text: 'مرحبا Hello',
      fontSize: 18,
      fontWeight: 700
    })
  })

  test('image fills travel inside the file as data URLs', async () => {
    const graph = new SceneGraph()
    const hash = computeImageHash(PNG)
    graph.images.set(hash, PNG)
    graph.createNode('RECTANGLE', graph.getPages()[0].id, {
      name: 'Photo',
      width: 20,
      height: 10,
      fills: [
        {
          type: 'IMAGE',
          color: { r: 0, g: 0, b: 0, a: 1 },
          opacity: 1,
          visible: true,
          imageHash: hash,
          imageScaleMode: 'FILL'
        }
      ]
    })

    const read = await roundTrip(graph)
    const photo = byName(read, 'Photo')
    expect(photo.fills[0]?.type).toBe('IMAGE')
    expect(photo.fills[0]?.imageHash).toBe(hash)
    expect(read.images.get(hash)).toEqual(PNG)
  })

  test('a document of several pages reports the pages the file leaves out', async () => {
    const graph = new SceneGraph()
    graph.addPage('Second')
    const written = await io.writeDocument('pen', graph)
    expect(written.warnings?.map((warning) => warning.code)).toContain('pen-pages')
  })
})
