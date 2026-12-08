import type * as v from 'valibot'

import type {
  helpArticleSchema,
  helpAskEventSchema,
  helpAskRequestSchema,
  helpChunkSchema,
  helpIndexSchema,
  helpLocaleSchema
} from './schema.js'

export type HelpLocale = v.InferOutput<typeof helpLocaleSchema>
export type HelpArticle = v.InferOutput<typeof helpArticleSchema>
export type HelpChunk = v.InferOutput<typeof helpChunkSchema>
export type HelpIndexData = v.InferOutput<typeof helpIndexSchema>
export type HelpAskRequest = v.InferOutput<typeof helpAskRequestSchema>
export type HelpAskEvent = v.InferOutput<typeof helpAskEventSchema>
export type HelpSource = Extract<HelpAskEvent, { type: 'sources' }>['sources'][number]
