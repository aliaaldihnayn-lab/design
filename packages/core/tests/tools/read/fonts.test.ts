import { describe, expect, test } from 'bun:test'

import { FigmaAPI } from '@lawha/core/figma-api'
import { compileScript } from '@lawha/core/tools'
import { SceneGraph } from '@lawha/scene-graph'

import { replaceFont } from '#core/tools/modify/text'
import { listMissingFonts } from '#core/tools/read/fonts'

/** Two pages of text, set in a commercial family the document names by its PostScript name. */
function document() {
  const graph = new SceneGraph()
  const figma = new FigmaAPI(graph)
  const first = graph.getPages()[0]?.id ?? graph.rootId
  const second = graph.addPage('Second').id
  const title = graph.createNode('TEXT', first, {
    name: 'Title',
    text: 'Hello',
    fontFamily: 'HelveticaNeueLTStd-Bd',
    fontWeight: 700,
    fontStyle: '75 Bold'
  })
  const body = graph.createNode('TEXT', second, {
    name: 'Body',
    text: 'Hello world',
    fontFamily: 'Inter',
    styleRuns: [{ start: 0, length: 5, style: { fontFamily: 'HelveticaNeueLTStd-Bd' } }]
  })
  const other = graph.createNode('TEXT', second, { name: 'Other', text: 'x', fontFamily: 'Inter' })
  return { graph, figma, title, body, other }
}

describe('missing font tools', () => {
  test('list_missing_fonts names each face, the layers in it, and families to replace it with', () => {
    const { figma, title } = document()
    const result = listMissingFonts.execute(figma, {}) as {
      count: number
      fonts: Array<{ family: string; style: string; nodeIds: string[]; suggestions: string[] }>
    }
    const helvetica = result.fonts.find((font) => font.family === 'HelveticaNeueLTStd-Bd')
    expect(helvetica?.nodeIds).toEqual([title.id])
    expect(helvetica?.style).toBe('75 Bold')
    // Its open twin first: Arimo has Helvetica's widths.
    expect(helvetica?.suggestions[0]).toBe('Arimo')
    expect(helvetica?.suggestions).not.toContain('HelveticaNeueLTStd-Bd')
  })

  test('replace_font sets the new family on every page, in ranges too, keeping weights', () => {
    const { graph, figma, title, body, other } = document()
    const result = replaceFont.execute(figma, { from: 'HelveticaNeueLTStd-Bd', to: 'Arimo' })
    expect(result).toMatchObject({ replaced: 2, ranges: 1 })
    const replacedTitle = graph.getNode(title.id)
    expect(replacedTitle?.fontFamily).toBe('Arimo')
    expect(replacedTitle?.fontWeight).toBe(700)
    // "75 Bold" is Helvetica's name for the face; in Arimo the weight names it.
    expect(replacedTitle?.fontStyle).toBeNull()
    expect(graph.getNode(body.id)?.styleRuns[0]?.style.fontFamily).toBe('Arimo')
    expect(graph.getNode(body.id)?.fontFamily).toBe('Inter')
    expect(graph.getNode(other.id)?.fontFamily).toBe('Inter')
  })

  test('replace_font on the page in view leaves other pages as they are', () => {
    const { graph, figma, title, body } = document()
    replaceFont.execute(figma, { from: 'HelveticaNeueLTStd-Bd', to: 'Arimo', scope: 'page' })
    expect(graph.getNode(title.id)?.fontFamily).toBe('Arimo')
    expect(graph.getNode(body.id)?.styleRuns[0]?.style.fontFamily).toBe('HelveticaNeueLTStd-Bd')
  })

  test('replace_font names the families in use when none is set in the one asked for', () => {
    const { figma } = document()
    const result = replaceFont.execute(figma, { from: 'Futura', to: 'Jost' })
    expect(result).toMatchObject({ error: expect.stringContaining('HelveticaNeueLTStd-Bd') })
  })

  test('a script replaces a font and reads the missing fonts through lawha', async () => {
    const { graph, figma, title } = document()
    const result = await compileScript(`
      const before = lawha.getMissingFonts().map((font) => font.family)
      const replaced = lawha.replaceFont('HelveticaNeueLTStd-Bd', 'Arimo', { style: '75 Bold' })
      return { before, replaced: replaced.nodeIds.length }
    `)(figma)
    expect(result).toMatchObject({ before: expect.arrayContaining(['HelveticaNeueLTStd-Bd']) })
    expect(graph.getNode(title.id)?.fontFamily).toBe('Arimo')
  })
})
