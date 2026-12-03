import type * as v from 'valibot'

import type { SceneNode } from '@lawha/scene-graph'

import type {
  LAYER_APPEARANCE,
  LAYER_KINDS,
  LAYER_STATES,
  layerFilterSchema,
  layerFilterScopeSchema,
  layerFontSelectorSchema
} from './schema'

export type LayerKind = (typeof LAYER_KINDS)[number]
export type LayerAppearance = (typeof LAYER_APPEARANCE)[number]
export type LayerState = (typeof LAYER_STATES)[number]
export type LayerFontSelector = v.InferOutput<typeof layerFontSelectorSchema>
export type LayerFilter = v.InferOutput<typeof layerFilterSchema>
export type LayerFilterScope = v.InferOutput<typeof layerFilterScopeSchema>

export interface LayerTextFace {
  family: string
  /** The face's name, as its text names it. */
  name: string
  /** The style the face loads as. */
  style: string
}

/** What the filter knows about one layer, read once and kept until the layer changes. */
export interface LayerFacts {
  kinds: ReadonlySet<LayerKind>
  normalizedName: string
  /** Each face its text draws in, keyed `family\0name`. */
  faces: ReadonlyMap<string, LayerTextFace>
  families: ReadonlySet<string>
  /** Faces only some of its characters draw in, keyed as `faces`. */
  partialFaces: ReadonlySet<string>
  fills: ReadonlySet<string>
  /** Font sizes its text draws at, its own and its ranges'. */
  fontSizes: ReadonlySet<number>
  /** Visible solid strokes as `#RRGGBB@weight`. */
  strokes: ReadonlySet<string>
  stroke: boolean
  effects: boolean
  variable: boolean
  styles: ReadonlySet<string>
  interactions: boolean
  stories: boolean
}

/** One face of a font family, with the text layers drawing in it. */
export interface LayerFontFaceFacet {
  style: string
  name: string
  count: number
  missing: boolean
}

export interface LayerFontFacet {
  family: string
  /** Text layers drawing in any face of the family. */
  count: number
  faces: LayerFontFaceFacet[]
  /** Whether some face of the family is not available, so it draws in a substitute. */
  missing: boolean
}

export interface LayerColorFacet {
  /** `#RRGGBB`. */
  color: string
  count: number
}

export interface LayerStyleFacet {
  id: string
  name: string
  count: number
}

export interface LayerFilterFacets {
  total: number
  kinds: Partial<Record<LayerKind, number>>
  fonts: LayerFontFacet[]
  fills: LayerColorFacet[]
  styles: LayerStyleFacet[]
}

export interface LayerFilterResult {
  /** Matching layers in the order the layers panel lists them, page by page. */
  matches: string[]
  /** Ancestors of matches that do not match themselves, which the tree shows for context. */
  context: Set<string>
  /** The page each match is on. */
  pages: Map<string, string>
  /** Why the name pattern could not be read; nothing matches while it is set. */
  nameError: string | null
}

export interface LayerFilterQueryOptions {
  /** Now, in milliseconds, for the recently edited state. */
  now?: number
  /** How recent an edit counts as recent; ten minutes unless given. */
  recentMs?: number
  /**
   * A further test every match passes, beside the filter's own; a query with one runs even when
   * the filter itself narrows nothing.
   */
  where?: (node: SceneNode, facts: LayerFacts) => boolean
  /** Looks only at the layers inside this one, on whatever page it is. */
  within?: string
  /** Leaves out hidden and locked layers, with everything inside them, as selecting does. */
  selectableOnly?: boolean
}
