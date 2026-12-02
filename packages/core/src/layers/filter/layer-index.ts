import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { colorToHex, tryParseColor } from '@lawha/scene-graph/color'
import { readComments } from '@lawha/scene-graph/comments'
import { isGeneratedFrame } from '@lawha/scene-graph/generated'

import { fontManager, type FontManager } from '#core/text/font/manager'

import { faceKey, readLayerFacts } from './facts'
import { layerNameMatcher } from './name'
import type {
  LayerColorFacet,
  LayerFacts,
  LayerFilter,
  LayerFilterFacets,
  LayerFilterQueryOptions,
  LayerFilterResult,
  LayerFilterScope,
  LayerFontFacet,
  LayerKind,
  LayerState
} from './types'

export const RECENT_EDIT_MS = 10 * 60 * 1000

/** Whether any part of the filter would narrow the layers. */
export function isLayerFilterActive(filter: LayerFilter): boolean {
  return (
    filter.name.trim() !== '' ||
    filter.kinds.length > 0 ||
    filter.fonts.length > 0 ||
    filter.fills.length > 0 ||
    filter.appearance.length > 0 ||
    filter.styles.length > 0 ||
    filter.states.length > 0
  )
}

export function emptyLayerFilter(): LayerFilter {
  return {
    name: '',
    regex: false,
    kinds: [],
    fonts: [],
    fills: [],
    appearance: [],
    styles: [],
    states: []
  }
}

/** The order the layers panel lists a layer's children in: its flow, else front-most first. */
function rowOrder(node: SceneNode): readonly string[] {
  return node.layoutMode === 'HORIZONTAL' || node.layoutMode === 'VERTICAL'
    ? node.childIds
    : node.childIds.toReversed()
}

function normalizedColor(input: string): string | null {
  const color = tryParseColor(input)
  return color ? colorToHex(color) : null
}

export interface LayerFilterIndexOptions {
  /** Whether a face is drawn in itself rather than a substitute. Defaults to the font manager. */
  isFaceAvailable?: (family: string, style: string) => boolean
}

interface Visit {
  node: SceneNode
  pageId: string
  hidden: boolean
  locked: boolean
}

/**
 * The layers of a page or a document, read once for the layers filter. Facts about each layer
 * are kept until an edit touches it, so a query walks the tree and compares, and an edit reads one
 * layer again rather than the whole document. Ancestors and order come from the graph at query
 * time, so moving layers needs nothing but the query.
 */
export class LayerFilterIndex {
  private readonly facts = new Map<string, LayerFacts>()
  private readonly edited = new Map<string, number>()
  private commented: Set<string> | null = null
  private facetCache: LayerFilterFacets | null = null
  private readonly isFaceAvailable: (family: string, style: string) => boolean

  constructor(
    private readonly graph: SceneGraph,
    private scope: LayerFilterScope,
    private pageId: string,
    options: LayerFilterIndexOptions = {}
  ) {
    this.isFaceAvailable = options.isFaceAvailable ?? defaultFaceAvailability(fontManager)
  }

  /** Looks at another page or scope; facts already read stay, since they do not depend on it. */
  setScope(scope: LayerFilterScope, pageId: string): void {
    if (scope === this.scope && pageId === this.pageId) return
    this.scope = scope
    this.pageId = pageId
    this.facetCache = null
  }

  /** `nodeId` changed or arrived: its facts are read again at the next query. */
  update(nodeId: string): void {
    this.facts.delete(nodeId)
    // A generated frame shows its body's fonts, so a change to the body is a change to it.
    const parentId = this.graph.getNode(nodeId)?.parentId
    if (parentId) this.facts.delete(parentId)
    if (nodeId === this.graph.rootId) this.commented = null
    this.facetCache = null
  }

  /** `nodeId` left the document. */
  remove(nodeId: string): void {
    this.facts.delete(nodeId)
    this.edited.delete(nodeId)
    this.facetCache = null
  }

  /** The tree changed shape: counts are taken again, facts stay. */
  restructured(): void {
    this.facetCache = null
  }

  /** Fonts loaded or failed: availability is read again. */
  fontsChanged(): void {
    this.facetCache = null
  }

  /** Remembers that `nodeId` was edited at `at`, for the recently edited state. */
  markEdited(nodeId: string, at: number): void {
    this.edited.set(nodeId, at)
  }

  query(filter: LayerFilter, options: LayerFilterQueryOptions = {}): LayerFilterResult {
    const result: LayerFilterResult = {
      matches: [],
      context: new Set(),
      pages: new Map(),
      nameError: null
    }
    if (!isLayerFilterActive(filter)) return result
    const name = layerNameMatcher(filter.name, filter.regex)
    if (!name.ok) {
      result.nameError = name.error
      return result
    }
    const now = options.now ?? Date.now()
    const recentMs = options.recentMs ?? RECENT_EDIT_MS
    const kinds = new Set(filter.kinds)
    const fonts = filter.fonts.map((font) =>
      font.style ? faceKey(font.family, font.style) : font.family
    )
    const fills = new Set(filter.fills.flatMap((fill) => normalizedColor(fill) ?? []))
    const styles = new Set(filter.styles)
    const appearance = new Set(filter.appearance)
    const states = new Set(filter.states)
    const commented = states.has('comments') ? this.commentedNodes() : null

    // One test per category in use: categories AND together, values inside one OR.
    type Test = (visit: Visit, facts: LayerFacts) => boolean
    const tests: Test[] = []
    const nameTest = name.test
    if (nameTest) tests.push(({ node }, facts) => nameTest(node.name, facts.normalizedName))
    if (kinds.size > 0) tests.push((_, facts) => [...facts.kinds].some((kind) => kinds.has(kind)))
    if (fonts.length > 0) {
      tests.push((_, facts) => fonts.some((key) => facts.faces.has(key) || facts.families.has(key)))
    }
    if (fills.size > 0) tests.push((_, facts) => [...facts.fills].some((fill) => fills.has(fill)))
    if (styles.size > 0) {
      tests.push((_, facts) => [...facts.styles].some((style) => styles.has(style)))
    }
    if (appearance.size > 0) {
      tests.push((_, facts) => [...appearance].some((flag) => facts[flag]))
    }
    if (states.size > 0) {
      const has: Record<LayerState, Test> = {
        hidden: (visit) => visit.hidden,
        locked: (visit) => visit.locked,
        interactions: (_, facts) => facts.interactions,
        stories: (_, facts) => facts.stories,
        comments: ({ node }) => !!commented?.has(node.id),
        recent: ({ node }) => {
          const edited = this.edited.get(node.id)
          return edited !== undefined && now - edited <= recentMs
        }
      }
      tests.push((visit, facts) => [...states].some((state) => has[state](visit, facts)))
    }
    const matches: Test = (visit, facts) => tests.every((check) => check(visit, facts))

    const path: string[] = []
    this.walk((visit, facts) => {
      if (!matches(visit, facts)) return
      result.matches.push(visit.node.id)
      result.pages.set(visit.node.id, visit.pageId)
      for (const id of path) result.context.add(id)
    }, path)
    for (const id of result.matches) result.context.delete(id)
    return result
  }

  /** What the scope holds, for the filter's choices: kinds, fonts, colours, and styles. */
  facets(): LayerFilterFacets {
    if (this.facetCache) return this.facetCache
    const kinds: Partial<Record<LayerKind, number>> = {}
    const families = new Map<string, { count: number; faces: Map<string, FaceCount> }>()
    const fills = new Map<string, number>()
    const styles = new Map<string, number>()
    let total = 0

    this.walk((_visit, facts) => {
      total++
      for (const kind of facts.kinds) kinds[kind] = (kinds[kind] ?? 0) + 1
      for (const fill of facts.fills) fills.set(fill, (fills.get(fill) ?? 0) + 1)
      for (const style of facts.styles) styles.set(style, (styles.get(style) ?? 0) + 1)
      for (const family of facts.families) {
        const entry = families.get(family) ?? { count: 0, faces: new Map<string, FaceCount>() }
        entry.count++
        families.set(family, entry)
      }
      for (const [key, detail] of facts.faces) {
        const entry = families.get(detail.family)
        if (!entry) continue
        const face = entry.faces.get(key) ?? { style: detail.style, name: detail.name, count: 0 }
        face.count++
        entry.faces.set(key, face)
      }
    })

    const fonts: LayerFontFacet[] = [...families]
      .map(([family, entry]) => {
        const faces = [...entry.faces.values()]
          .map((face) => ({ ...face, missing: !this.isFaceAvailable(family, face.style) }))
          .sort((a, b) => a.name.localeCompare(b.name))
        return { family, count: entry.count, faces, missing: faces.some((face) => face.missing) }
      })
      .sort((a, b) => a.family.localeCompare(b.family))
    const colorFacets: LayerColorFacet[] = [...fills]
      .map(([color, count]) => ({ color, count }))
      .sort((a, b) => b.count - a.count || a.color.localeCompare(b.color))
    const names = this.styleNames()
    this.facetCache = {
      total,
      kinds,
      fonts,
      fills: colorFacets,
      styles: [...styles]
        .map(([id, count]) => ({ id, name: names.get(id) ?? id, count }))
        .sort((a, b) => a.name.localeCompare(b.name))
    }
    return this.facetCache
  }

  private factsOf(node: SceneNode): LayerFacts {
    const known = this.facts.get(node.id)
    if (known) return known
    const facts = readLayerFacts(this.graph, node)
    this.facts.set(node.id, facts)
    return facts
  }

  private roots(): Array<{ pageId: string }> {
    if (this.scope === 'page') return [{ pageId: this.pageId }]
    return this.graph.getPages().map((page) => ({ pageId: page.id }))
  }

  /** Visits every layer in scope in the panel's order, with the ancestors on `path`. */
  private walk(visit: (visit: Visit, facts: LayerFacts) => void, path: string[] = []): void {
    const graph = this.graph
    const descend = (parent: SceneNode, pageId: string, hidden: boolean, locked: boolean) => {
      for (const childId of rowOrder(parent)) {
        const node = graph.getNode(childId)
        if (!node || node.internalOnly) continue
        const entry: Visit = {
          node,
          pageId,
          hidden: hidden || !node.visible,
          locked: locked || node.locked
        }
        visit(entry, this.factsOf(node))
        // A generated frame, such as a sticky note, is one layer, as the panel lists it.
        if (node.childIds.length === 0 || isGeneratedFrame(node)) continue
        path.push(node.id)
        descend(node, pageId, entry.hidden, entry.locked)
        path.pop()
      }
    }
    for (const { pageId } of this.roots()) {
      const page = graph.getNode(pageId)
      if (page) descend(page, pageId, false, false)
    }
  }

  private commentedNodes(): Set<string> {
    if (this.commented) return this.commented
    this.commented = new Set(
      readComments(this.graph).flatMap((thread) =>
        !thread.deleted && thread.nodeId ? [thread.nodeId] : []
      )
    )
    return this.commented
  }

  private styleNames(): Map<string, string> {
    const names = new Map<string, string>()
    for (const node of this.graph.getAllNodes()) {
      if (node.sharedStyleType && node.source.id) names.set(node.source.id, node.name)
    }
    return names
  }
}

interface FaceCount {
  style: string
  name: string
  count: number
}

function defaultFaceAvailability(manager: FontManager) {
  return (family: string, style: string) => {
    const source = manager.loadedFontSource(family, style)
    return source !== null && source !== 'stand-in'
  }
}
