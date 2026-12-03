import type { Fill, SceneGraph, SceneNode } from '@lawha/scene-graph'
import { colorToHex } from '@lawha/scene-graph/color'
import { generatedFrameText, isGeneratedFrame } from '@lawha/scene-graph/generated'
import { referencedStyleIds } from '@lawha/scene-graph/shared-styles'
import { hasStories } from '@lawha/scene-graph/stories'

import { getPluginData } from '#core/figma-api/plugin-data'
import { INTERACTIONS_KEY, readInteractions } from '#core/prototype/model'

import { usedTextFaces } from './faces'
import { layerKinds } from './kinds'
import { normalizeLayerName } from './name'
import type { LayerFacts, LayerTextFace } from './types'

/** A font face as the facts key it: by family and the face's own name. */
export function faceKey(family: string, name: string): string {
  return `${family}\0${name}`
}

function strokeKeys(node: SceneNode): Set<string> {
  const keys = new Set<string>()
  for (const stroke of node.strokes) {
    if (stroke.type === 'SOLID' && stroke.visible && stroke.opacity > 0) {
      keys.add(`${colorToHex(stroke.color)}@${stroke.weight}`)
    }
  }
  return keys
}

function solidColors(fills: readonly Fill[], into: Set<string>) {
  for (const fill of fills) {
    if (fill.type === 'SOLID' && fill.visible && fill.opacity > 0) into.add(colorToHex(fill.color))
  }
}

/**
 * Whether a layer has prototype interactions. Lawha's own list decides when it is set, even
 * empty; otherwise a layer read from a `.fig` file has them when Figma's record lists any, which
 * is read without resolving their targets.
 */
function hasInteractions(node: SceneNode): boolean {
  if (getPluginData(node, INTERACTIONS_KEY)) return readInteractions(node).length > 0
  const raw: unknown = node.source.fig.rawNodeFields.prototypeInteractions
  return Array.isArray(raw) && raw.length > 0
}

/** The text a layer shows in its own fonts: itself, or a generated frame's body. */
function textOf(graph: SceneGraph, node: SceneNode): SceneNode | undefined {
  if (node.type === 'TEXT') return node
  return isGeneratedFrame(node) ? generatedFrameText(graph, node) : undefined
}

export function readLayerFacts(graph: SceneGraph, node: SceneNode): LayerFacts {
  const faces = new Map<string, LayerTextFace>()
  const families = new Set<string>()
  const partialFaces = new Set<string>()
  const fills = new Set<string>()
  const fontSizes = new Set<number>()
  solidColors(node.fills, fills)
  let variable = Object.keys(node.boundVariables).length > 0

  const text = textOf(graph, node)
  if (text && text.text.length > 0) {
    fontSizes.add(text.fontSize)
    for (const face of usedTextFaces(text)) {
      const key = faceKey(face.family, face.name)
      faces.set(key, { family: face.family, name: face.name, style: face.style })
      families.add(face.family)
      if (face.partial) partialFaces.add(key)
    }
    for (const run of text.styleRuns) {
      if (run.style.fills) solidColors(run.style.fills, fills)
      if (run.style.fontSize !== undefined) fontSizes.add(run.style.fontSize)
      if (run.style.boundVariables && Object.keys(run.style.boundVariables).length > 0) {
        variable = true
      }
    }
  }

  return {
    kinds: new Set(layerKinds(node)),
    normalizedName: normalizeLayerName(node.name),
    faces,
    families,
    partialFaces,
    fills,
    fontSizes,
    strokes: strokeKeys(node),
    stroke: node.strokes.some((stroke) => stroke.visible && stroke.opacity > 0),
    effects: node.effects.some((effect) => effect.visible),
    variable,
    styles: new Set(referencedStyleIds(node)),
    interactions: hasInteractions(node),
    stories: hasStories(node)
  }
}
