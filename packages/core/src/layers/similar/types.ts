import type * as v from 'valibot'

import type { Rect } from '@lawha/scene-graph/primitives'

import type { selectOnlyFilterSchema, similarCriterionSchema, similarScopeSchema } from './schema'

export type SimilarCriterion = v.InferOutput<typeof similarCriterionSchema>
export type SimilarScope = v.InferOutput<typeof similarScopeSchema>
export type SelectOnlyFilter = v.InferOutput<typeof selectOnlyFilterSchema>

export interface FindSimilarOptions {
  /** The page searched when the scope is the page; the templates' own page otherwise. */
  pageId: string
  /** The current page (default), or the frame around each template. */
  scope?: SimilarScope
  /** Keeps only layers that touch this canvas area. */
  area?: Rect
}
