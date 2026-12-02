import { uniqBy } from 'es-toolkit'

import { faceLoadKey, standardStyleName } from '@lawha/scene-graph/font-style'

import { recordEdit } from '#core/editor/history/edit'
import type { EditorContext } from '#core/editor/types'
import {
  replaceGraphFont,
  type FontReplacement,
  type FontReplacementResult
} from '#core/text/font/replace'

/** Where a font is replaced: every page of the document, or the page in view. */
export type FontReplacementScope = 'document' | 'page'

/** Replacing one font family with another across a document, as the Missing fonts dialog does. */
export function createFontReplaceActions(ctx: EditorContext) {
  function roots(scope: FontReplacementScope): string[] {
    return scope === 'page'
      ? [ctx.state.currentPageId]
      : ctx.graph.getPages().map((page) => page.id)
  }

  /** The weights and slants the text set in `from` uses, so `to` is loaded in each first. */
  function facesIn(from: string, rootIds: readonly string[]) {
    const faces: { weight: number; italic: boolean }[] = []
    const stack = [...rootIds]
    while (stack.length > 0) {
      const node = ctx.graph.getNode(stack.pop() ?? '')
      if (!node) continue
      stack.push(...node.childIds)
      if (node.type !== 'TEXT') continue
      if (node.fontFamily === from) faces.push({ weight: node.fontWeight, italic: node.italic })
      for (const { style } of node.styleRuns) {
        if (style.fontFamily !== from) continue
        faces.push({
          weight: style.fontWeight ?? node.fontWeight,
          italic: style.italic ?? node.italic
        })
      }
    }
    return uniqBy(faces, (face) => `${face.weight}${face.italic ? 'i' : ''}`)
  }

  /**
   * Sets `to` wherever text is set in `from`, in one undo step, once `to` is loaded in every
   * weight the text uses so it is laid out once. Each text keeps its weight and slant.
   */
  async function replaceFont(
    replacement: FontReplacement,
    scope: FontReplacementScope = 'document'
  ): Promise<FontReplacementResult> {
    const graph = ctx.graph
    const rootIds = roots(scope)
    await Promise.all(
      facesIn(replacement.from, rootIds).map((face) =>
        ctx.loadFont(replacement.to, faceLoadKey(face.weight, face.italic)).catch(() => null)
      )
    )
    // Another document opened while the faces loaded.
    if (ctx.graph !== graph) return { nodeIds: [], ranges: 0 }
    const result = recordEdit(ctx, { label: 'Replace font' }, () =>
      replaceGraphFont(graph, rootIds, replacement, standardStyleName)
    )
    for (const id of result.nodeIds) ctx.runLayoutForNode(id)
    ctx.requestRender()
    return result
  }

  return { replaceFont }
}
