import * as v from 'valibot'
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

const frontmatterSchema = v.object({
  title: v.string(),
  help: v.object({
    category: v.string(),
    order: v.number(),
    related: v.optional(v.array(v.string()), [])
  })
})

export default createContentLoader(['help/*.md', 'en/help/*.md'], {
  transform(pages): HelpNavArticle[] {
    return pages.flatMap((page) => {
      const match = /^\/(en\/)?help\/([a-z0-9-]+)$/.exec(page.url)
      const parsed = v.safeParse(frontmatterSchema, page.frontmatter)
      if (!match?.[2] || !parsed.success) return []
      const { title, help } = parsed.output
      return [
        {
          url: page.url,
          slug: match[2],
          locale: match[1] ? 'en' : 'ar',
          title,
          category: help.category,
          order: help.order,
          related: help.related
        }
      ]
    })
  }
})
