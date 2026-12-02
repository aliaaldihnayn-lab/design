import { omit } from 'es-toolkit'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'

/** A family to replace and the family to set in its place. */
export interface FontReplacement {
  /** The family as the document names it. */
  from: string
  /** The family to set instead. */
  to: string
  /** Only text set in this face of `from` ("Bold", "75 Bold"), when given. */
  style?: string
}

/** What a replacement changed. */
export interface FontReplacementResult {
  /** The text layers it changed. */
  nodeIds: string[]
  /** How many character ranges with a family of their own it changed besides. */
  ranges: number
}

/** The text layers under the roots, and the roots that are text. */
function textLayers(graph: SceneGraph, rootIds: readonly string[]): SceneNode[] {
  const texts: SceneNode[] = []
  const stack = [...rootIds]
  while (stack.length > 0) {
    const node = graph.getNode(stack.pop() ?? '')
    if (!node) continue
    if (node.type === 'TEXT') texts.push(node)
    for (const childId of node.childIds) stack.push(childId)
  }
  return texts
}

/** Whether text set in `family` and `fontStyle` is set in the face a replacement names. */
function replaces(
  replacement: FontReplacement,
  family: string,
  fontStyle: string | null | undefined,
  weightName: string
): boolean {
  if (family !== replacement.from) return false
  if (!replacement.style) return true
  return [fontStyle, weightName].some(
    (name) =>
      name?.toLowerCase().replace(/\s+/gu, '') ===
      replacement.style?.toLowerCase().replace(/\s+/gu, '')
  )
}

/**
 * Sets `to` wherever the text under the roots is set in `from`, the text's own family and every
 * character range's, keeping each one's weight and slant. A face named by `from`'s own name for
 * it ("Book", "75 Bold") is named by its weight in `to`. The caller records the edit and loads the
 * faces it now draws in.
 */
export function replaceGraphFont(
  graph: SceneGraph,
  rootIds: readonly string[],
  replacement: FontReplacement,
  weightName: (weight: number, italic: boolean) => string
): FontReplacementResult {
  const nodeIds: string[] = []
  let ranges = 0
  for (const node of textLayers(graph, rootIds)) {
    const own = replaces(
      replacement,
      node.fontFamily,
      node.fontStyle,
      weightName(node.fontWeight, node.italic)
    )
    let changedRuns = 0
    const styleRuns = node.styleRuns.map((run) => {
      const family = run.style.fontFamily
      // A range in the text's own family loses a face named by the old family's name for it.
      if (family === undefined) {
        return own && run.style.fontStyle ? { ...run, style: omit(run.style, ['fontStyle']) } : run
      }
      const weight = run.style.fontWeight ?? node.fontWeight
      const italic = run.style.italic ?? node.italic
      if (!replaces(replacement, family, run.style.fontStyle, weightName(weight, italic)))
        return run
      changedRuns++
      return { ...run, style: { ...omit(run.style, ['fontStyle']), fontFamily: replacement.to } }
    })
    if (!own && changedRuns === 0) continue
    const changes: Partial<SceneNode> = { styleRuns }
    if (own) {
      changes.fontFamily = replacement.to
      changes.fontStyle = null
    }
    graph.updateNode(node.id, changes)
    nodeIds.push(node.id)
    ranges += changedRuns
  }
  return { nodeIds, ranges }
}
