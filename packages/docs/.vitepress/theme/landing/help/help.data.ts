import { createContentLoader } from 'vitepress'

/** One Help Center article as the site's navigation lists it. */
export interface HelpNavArticle {
  url: string
  slug: string
  locale: 'ar' | 'en'
  title: string
  category: string
  order: number
  related: string[]
}

declare const data: HelpNavArticle[]
export { data }

function field(record: Record<string, unknown>, key: string): unknown {
  return record[key]
}

export default createContentLoader(['help/*.md', 'en/help/*.md'], {
  transform(pages): HelpNavArticle[] {
    return pages.flatMap((page) => {
      const help = page.frontmatter.help
      if (typeof help !== 'object' || help === null) return []
      const meta = help as Record<string, unknown>
      const match = /^\/(en\/)?help\/([a-z0-9-]+)$/.exec(page.url)
      if (!match?.[2]) return []
      const related = field(meta, 'related')
      return [
        {
          url: page.url,
          slug: match[2],
          locale: match[1] ? 'en' : 'ar',
          title: String(page.frontmatter.title ?? match[2]),
          category: String(field(meta, 'category') ?? ''),
          order: Number(field(meta, 'order') ?? 0),
          related: Array.isArray(related) ? related.map(String) : []
        }
      ]
    })
  }
})
