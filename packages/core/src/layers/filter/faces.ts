import type { CharacterStyleOverride, SceneNode } from '@lawha/scene-graph'

import { textFaceName } from '#core/text/font/names'
import { textFontFace } from '#core/text/requirements/collect'

/** A face some characters of a text draw in. */
export interface UsedTextFace {
  family: string
  /** The style the face loads as. */
  style: string
  /** The face's name, as its text names it ("Book", "Semi Bold"). */
  name: string
  /** Whether only some of the text's characters draw in it. */
  partial: boolean
}

/**
 * The faces a text's characters actually draw in: each style run's, and the text's own only where
 * some characters lie outside every run. Text whose runs cover it all does not use its base face,
 * and a face only one run uses is marked partial.
 */
export function usedTextFaces(node: SceneNode): UsedTextFace[] {
  const length = node.text.length
  const runs = node.styleRuns
    .filter((run) => run.length > 0 && run.start < length)
    .toSorted((a, b) => a.start - b.start)
  const styles: Array<{ style: CharacterStyleOverride; characters: number }> = []
  let covered = 0
  let cursor = 0
  for (const run of runs) {
    const start = Math.max(run.start, cursor)
    const end = Math.min(run.start + run.length, length)
    if (end <= start) continue
    styles.push({ style: run.style, characters: end - start })
    covered += end - start
    cursor = end
  }
  if (covered < length || length === 0) styles.push({ style: {}, characters: length - covered })

  const faces = new Map<string, UsedTextFace & { characters: number }>()
  for (const { style, characters } of styles) {
    const face = textFontFace(node, style)
    const name = textFaceName(node, style)
    const key = `${face.family}\0${name}`
    const known = faces.get(key)
    if (known) known.characters += characters
    else {
      faces.set(key, {
        family: face.family,
        style: face.style,
        name,
        partial: false,
        characters
      })
    }
  }
  return [...faces.values()].map(({ characters, ...face }) => ({
    ...face,
    partial: length > 0 && characters < length
  }))
}
