import type { HelpLocale } from './types.js'

/** The docs site, which publishes the Help Center at `/help` (Arabic) and `/en/help` (English). */
export const HELP_SITE_ORIGIN = 'https://lawha-docs.pages.dev'
/** The web app's Vercel deployment, which serves the Help Center's AI endpoint. */
export const HELP_WEB_APP_ORIGIN = 'https://lawha-aliaaldihnayn-4860.vercel.app'
export const HELP_ASK_PATH = '/api/help/ask'

/** The path of an article, or of the Help Center's home without a slug, on the docs site. */
export function helpArticlePath(locale: HelpLocale, slug?: string, anchor?: string): string {
  const base = locale === 'ar' ? '/help/' : '/en/help/'
  if (!slug) return base
  return `${base}${slug}${anchor ? `#${encodeURIComponent(anchor)}` : ''}`
}

export function helpArticleURL(locale: HelpLocale, slug?: string, anchor?: string): string {
  return `${HELP_SITE_ORIGIN}${helpArticlePath(locale, slug, anchor)}`
}

/** The help locale and article a Help Center URL or path points at, or null for another page. */
export function helpArticleFromURL(
  href: string
): { locale: HelpLocale; slug: string | null; anchor: string } | null {
  let url: URL
  try {
    url = new URL(href, HELP_SITE_ORIGIN)
  } catch {
    return null
  }
  const match = /^\/(en\/)?help\/(?:([a-z0-9-]+?)(?:\.html)?)?\/?$/.exec(url.pathname)
  if (!match) return null
  return {
    locale: match[1] ? 'en' : 'ar',
    slug: match[2] || null,
    anchor: decodeURIComponent(url.hash.slice(1))
  }
}
