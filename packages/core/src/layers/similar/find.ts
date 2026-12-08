import { uniq } from 'es-toolkit'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import type { Rect } from '@lawha/scene-graph/primitives'

import { LayerFilterIndex, emptyLayerFilter, type LayerFacts } from '#core/layers/filter'

import { layerOutline, outlineInside, outlineTouches, type LayerOutline } from './area'
import { similarMatcher, similarTemplate, type SimilarTemplate } from './match'
import type { FindSimilarOptions, SimilarCriterion } from './types'

type LayerTest = (node: SceneNode, facts: LayerFacts) => boolean

const PARENT_FRAME_TYPES: ReadonlySet<SceneNode['type']> = new Set([
  'FRAME',
  'SECTION',
  'COMPONENT',
  'COMPONENT_SET',
  'INSTANCE'
])

/** The frame, section, component, or instance a layer sits in; none on the page itself. */
export function parentFrameOf(graph: SceneGraph, node: SceneNode): SceneNode | null {
  for (let id = node.parentId; id;) {
    const parent = graph.getNode(id)
    if (!parent || parent.type === 'CANVAS') return null
    if (PARENT_FRAME_TYPES.has(parent.type)) return parent
    id = parent.parentId
  }
  return null
}

/** The selection's layers read as templates, with the facts index that read them. */
export function readTemplates(
  graph: SceneGraph,
  ids: Iterable<string>,
  index: LayerFilterIndex
): SimilarTemplate[] {
  return [...ids].flatMap((id) => {
    const node = graph.getNode(id)
    return node ? [similarTemplate(node, index.factsOf(node))] : []
  })
}

/**
 * Whether a layer is in an area as a marquee takes it: an open frame or section holding layers
 * when the area covers it whole, as Figma takes one, anything else when the area touches it.
 */
function inArea(graph: SceneGraph, node: SceneNode, outline: LayerOutline, area: Rect): boolean {
  return graph.isOpenContainer(node.id)
    ? outlineInside(outline, area)
    : outlineTouches(outline, area)
}

/**
 * Layers on the page, or inside one layer, that pass a test, skipping hidden and locked ones and
 * what they hold, in the layers panel's order. Layers inside instances count, as Figma lets their
 * text and fills be selected and changed.
 */
export function findSelectableLayers(
  graph: SceneGraph,
  test: LayerTest,
  options: { pageId: string; within?: string; index?: LayerFilterIndex }
): string[] {
  const index = options.index ?? new LayerFilterIndex(graph, 'page', options.pageId)
  return index.query(emptyLayerFilter(), {
    where: test,
    within: options.within,
    selectableOnly: true
  }).matches
}

/**
 * Layers like the template layers by every criterion, on the page or in each template's parent
 * frame, and touching an area when one is given. The templates themselves match.
 */
export function findSimilarLayers(
  graph: SceneGraph,
  templateIds: Iterable<string>,
  criteria: readonly SimilarCriterion[],
  options: FindSimilarOptions,
  index = new LayerFilterIndex(graph, 'page', options.pageId)
): string[] {
  const ids = [...templateIds]
  const templates = readTemplates(graph, ids, index)
  if (templates.length === 0 || criteria.length === 0) return []
  const test = similarMatcher(templates, criteria)

  let matches: string[]
  if (options.scope === 'parent') {
    const scopes = uniq(
      ids.flatMap((id) => {
        const node = graph.getNode(id)
        return node ? [parentFrameOf(graph, node)?.id ?? options.pageId] : []
      })
    )
    matches = uniq(
      scopes.flatMap((scope) =>
        scope === options.pageId
          ? findSelectableLayers(graph, test, { pageId: options.pageId, index })
          : findSelectableLayers(graph, test, { pageId: options.pageId, within: scope, index })
      )
    )
  } else {
    matches = findSelectableLayers(graph, test, { pageId: options.pageId, index })
  }

  const area = options.area
  if (!area) return matches
  return matches.filter((id) => {
    const node = graph.getNode(id)
    return !!node && inArea(graph, node, layerOutline(node, graph), area)
  })
}

/**
 * The layers a filtered marquee can pick, found once when it starts with their drawn outlines, so
 * each pointer move only compares rectangles, however large the page.
 */
export interface AreaSelection {
  /** How many layers the marquee could pick anywhere on the page. */
  readonly candidates: number
  /** The candidates the area picks, in the layers panel's order. */
  pick(area: Rect): string[]
  /** Whether a layer is one the marquee could pick. */
  has(id: string): boolean
}

export function prepareAreaSelection(
  graph: SceneGraph,
  pageId: string,
  test: LayerTest,
  index?: LayerFilterIndex
): AreaSelection {
  const entries = findSelectableLayers(graph, test, { pageId, index }).flatMap((id) => {
    const node = graph.getNode(id)
    if (!node) return []
    return [{ id, outline: layerOutline(node, graph), enclose: graph.isOpenContainer(id) }]
  })
  const ids = new Set(entries.map((entry) => entry.id))
  return {
    candidates: entries.length,
    has: (id) => ids.has(id),
    pick: (area) =>
      entries
        .filter(({ outline, enclose }) =>
          enclose ? outlineInside(outline, area) : outlineTouches(outline, area)
        )
        .map(({ id }) => id)
  }
}
