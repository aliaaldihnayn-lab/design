import * as v from 'valibot'

// Modules under `src/app/help` that the Help Center's Vercel Function also runs (`api/help/ask.ts`)
// import each other with `.js` specifiers, which Node's ES modules need once Vercel compiles them.

export const helpLocaleSchema = v.picklist(['ar', 'en'])

export const helpArticleSchema = v.object({
  slug: v.string(),
  locale: helpLocaleSchema,
  title: v.string(),
  description: v.string(),
  category: v.string(),
  order: v.number(),
  keywords: v.array(v.string()),
  related: v.array(v.string()),
  /** The article's Markdown without its frontmatter, for reading it inside the app. */
  markdown: v.string()
})

export const helpChunkSchema = v.object({
  /** `<locale>/<slug>#<anchor>`, unique across the index. */
  id: v.string(),
  slug: v.string(),
  locale: helpLocaleSchema,
  title: v.string(),
  heading: v.string(),
  /** The heading's anchor on the published page, empty for the article's opening. */
  anchor: v.string(),
  keywords: v.string(),
  text: v.string()
})

export const helpIndexSchema = v.object({
  version: v.literal(1),
  articles: v.array(helpArticleSchema),
  chunks: v.array(helpChunkSchema)
})

/** What the Help Center's AI answer endpoint takes. */
export const helpAskRequestSchema = v.object({
  question: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(500)),
  locale: v.optional(helpLocaleSchema)
})

/** One line of the endpoint's NDJSON stream. */
export const helpAskEventSchema = v.variant('type', [
  v.object({
    type: v.literal('sources'),
    sources: v.array(v.object({ title: v.string(), url: v.string(), slug: v.string() }))
  }),
  v.object({ type: v.literal('delta'), text: v.string() }),
  v.object({ type: v.literal('done') }),
  v.object({ type: v.literal('error'), code: v.string() })
])
