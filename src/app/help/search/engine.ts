import MiniSearch, { type Query, type SearchResult } from 'minisearch'

import type { HelpArticle, HelpChunk, HelpIndexData, HelpLocale } from '../types.js'
import { helpTerm, helpTerms, helpTokens, normalizeHelpText } from './normalize.js'
import { expandHelpTerm } from './synonyms.js'

/** One article found for a query, at its best matching section. */
export interface HelpSearchHit {
  slug: string
  locale: HelpLocale
  title: string
  description: string
  category: string
  heading: string
  anchor: string
  snippet: string
  score: number
}

/** A section of an article found for a question, with its text for an answer to quote. */
export interface HelpPassage {
  chunk: HelpChunk
  score: number
}

export interface HelpSearchOptions {
  locale: HelpLocale
  limit?: number
}

export interface HelpSearch {
  readonly articles: readonly HelpArticle[]
  article(locale: HelpLocale, slug: string): HelpArticle | undefined
  search(query: string, options: HelpSearchOptions): HelpSearchHit[]
  retrieve(question: string, options: HelpSearchOptions & { perArticle?: number }): HelpPassage[]
}

const FIELD_BOOST = { title: 4, heading: 2.5, keywords: 3, text: 1 }
const SNIPPET_LENGTH = 160
const DEFAULT_RESULTS = 8
const DEFAULT_PASSAGES = 6
/** Passages scoring under this share of the best one are left out of an answer's context. */
const PASSAGE_SCORE_FLOOR = 0.2

function snippet(text: string): string {
  return text.length <= SNIPPET_LENGTH ? text : `${text.slice(0, SNIPPET_LENGTH).trimEnd()}…`
}

/**
 * The query as index terms, each widened to its synonyms: a term matches when any of its spellings
 * or translations does, and articles that match more of the question's terms rank first.
 */
function expandedQuery(query: string): Query | null {
  const terms = helpTerms(query)
  if (terms.length === 0) return null
  return {
    combineWith: 'OR',
    queries: terms.map((term, index) => ({
      combineWith: 'OR',
      queries: [...expandHelpTerm(term)],
      // What is typed last may be unfinished, so it also matches longer words.
      prefix: (candidate: string) => candidate.length >= 3 && index === terms.length - 1,
      fuzzy: (candidate: string) => (candidate.length >= 6 ? 0.2 : false)
    }))
  }
}

export function createHelpSearch(data: HelpIndexData): HelpSearch {
  const index = new MiniSearch<HelpChunk>({
    idField: 'id',
    fields: ['title', 'heading', 'keywords', 'text'],
    storeFields: ['locale', 'slug'],
    tokenize: (text) => helpTokens(normalizeHelpText(text)),
    processTerm: (term) => helpTerm(term),
    searchOptions: {
      boost: FIELD_BOOST,
      // Query terms arrive already normalized and stemmed by `expandedQuery`.
      processTerm: (term) => term
    }
  })
  index.addAll(data.chunks)

  const chunks = new Map(data.chunks.map((chunk) => [chunk.id, chunk]))
  const articles = new Map(
    data.articles.map((article) => [`${article.locale}/${article.slug}`, article])
  )

  function results(query: string, locale: HelpLocale): SearchResult[] {
    const expanded = expandedQuery(query)
    if (!expanded) return []
    return index.search(expanded, { filter: (result) => result.locale === locale })
  }

  return {
    articles: data.articles,
    article: (locale, slug) => articles.get(`${locale}/${slug}`),
    search(query, { locale, limit = DEFAULT_RESULTS }) {
      const hits: HelpSearchHit[] = []
      const seen = new Set<string>()
      for (const result of results(query, locale)) {
        const chunk = chunks.get(String(result.id))
        if (!chunk || seen.has(chunk.slug)) continue
        const article = articles.get(`${chunk.locale}/${chunk.slug}`)
        if (!article) continue
        seen.add(chunk.slug)
        hits.push({
          slug: article.slug,
          locale: article.locale,
          title: article.title,
          description: article.description,
          category: article.category,
          heading: chunk.anchor ? chunk.heading : '',
          anchor: chunk.anchor,
          snippet: snippet(chunk.text),
          score: result.score
        })
        if (hits.length >= limit) break
      }
      return hits
    },
    retrieve(question, { locale, limit = DEFAULT_PASSAGES, perArticle = 3 }) {
      const found = results(question, locale)
      const best = found[0]?.score ?? 0
      const perSlug = new Map<string, number>()
      const passages: HelpPassage[] = []
      for (const result of found) {
        if (result.score < best * PASSAGE_SCORE_FLOOR) break
        const chunk = chunks.get(String(result.id))
        if (!chunk) continue
        const taken = perSlug.get(chunk.slug) ?? 0
        if (taken >= perArticle) continue
        perSlug.set(chunk.slug, taken + 1)
        passages.push({ chunk, score: result.score })
        if (passages.length >= limit) break
      }
      return passages
    }
  }
}
