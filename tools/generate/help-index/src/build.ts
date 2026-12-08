import type { Heading, Root, RootContent } from 'mdast'
import { fromMarkdown } from 'mdast-util-from-markdown'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { toString } from 'mdast-util-to-string'
import { gfm } from 'micromark-extension-gfm'
import * as v from 'valibot'
import { parse as parseYAML } from 'yaml'

import { HELP_CATEGORY_IDS } from '@/app/help/categories'
import { helpLocaleSchema } from '@/app/help/schema'
import type { HelpArticle, HelpChunk, HelpIndexData, HelpLocale } from '@/app/help/types'

/** A Help Center page as read from the docs site: its path under `packages/docs` and its text. */
export interface HelpSourceFile {
  path: string
  source: string
}

const frontmatterSchema = v.object({
  title: v.string(),
  description: v.string(),
  layout: v.literal('help'),
  dir: v.optional(v.literal('rtl')),
  help: v.object({
    category: v.picklist(HELP_CATEGORY_IDS),
    order: v.number(),
    keywords: v.array(v.string()),
    related: v.optional(v.array(v.string()), [])
  })
})

const FRONTMATTER = /^---\n([\s\S]*?)\n---\n/
/** VitePress containers (`::: info Title`), which plain Markdown readers do not know. */
const CONTAINER = /^:::\s*(\w+)\s*(.*)\n([\s\S]*?)^:::\s*$/gm

/** The help locale and article slug of a page path, or null for a page that is not an article. */
export function helpPagePath(path: string): { locale: HelpLocale; slug: string } | null {
  const match = /^(en\/)?help\/([a-z0-9-]+)\.md$/.exec(path)
  const slug = match?.[2]
  if (!match || !slug || slug === 'index') return null
  return { locale: v.parse(helpLocaleSchema, match[1] ? 'en' : 'ar'), slug }
}

/** VitePress's own heading anchors (`slugify` in vitepress/src/node/slugify.ts). */
export function headingAnchor(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      // oxlint-disable-next-line no-control-regex -- VitePress strips control characters too.
      .replace(/[\u0000-\u001F]/g, '')
      .replace(/[\s~`!@#$%^&*()\-_+=[\]{}|\\;:"'“”‘’<>,.?/]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/^(\d)/, '_$1')
      .toLowerCase()
  )
}

/** Containers as Markdown quotes, so the app's Markdown renderer shows them. */
function plainMarkdown(body: string): string {
  return body.replace(CONTAINER, (_match, _kind: string, title: string, content: string) => {
    const lines = [title.trim() ? `**${title.trim()}**` : '', ...content.trimEnd().split('\n')]
    return lines
      .filter((line, index) => index > 0 || line)
      .map((line) => (line ? `> ${line}` : '>'))
      .join('\n')
  })
}

/** Blocks whose children are read apart, so list items and table cells do not run together. */
const CONTAINERS = new Set(['list', 'listItem', 'table', 'tableRow', 'blockquote'])

function blockText(node: RootContent): string[] {
  if (CONTAINERS.has(node.type) && 'children' in node)
    return node.children.flatMap((child) => blockText(child))
  return [toString(node, { includeImageAlt: false })]
}

function sectionText(nodes: RootContent[]): string {
  return nodes
    .flatMap((node) => blockText(node))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function readArticle(file: HelpSourceFile): { article: HelpArticle; chunks: HelpChunk[] } {
  const place = helpPagePath(file.path)
  if (!place) throw new Error(`${file.path} is not a Help Center article`)
  const match = FRONTMATTER.exec(file.source)
  if (!match?.[1]) throw new Error(`${file.path} has no frontmatter`)
  const meta = v.parse(frontmatterSchema, parseYAML(match[1]))
  if ((meta.dir === 'rtl') !== (place.locale === 'ar'))
    throw new Error(`${file.path} must set dir: rtl exactly when it is Arabic`)
  const markdown = plainMarkdown(file.source.slice(match[0].length).trim())
  const tree: Root = fromMarkdown(markdown, {
    extensions: [gfm()],
    mdastExtensions: [gfmFromMarkdown()]
  })

  const keywords = [...meta.help.keywords, meta.description].join(' ')
  const sections: { heading: string; anchor: string; nodes: RootContent[] }[] = [
    { heading: meta.title, anchor: '', nodes: [] }
  ]
  for (const node of tree.children) {
    if (node.type === 'heading' && node.depth === 1) continue
    if (node.type === 'heading' && (node satisfies Heading).depth === 2) {
      const heading = toString(node)
      sections.push({ heading, anchor: headingAnchor(heading), nodes: [] })
      continue
    }
    sections.at(-1)?.nodes.push(node)
  }

  const chunks = sections.flatMap((section, index): HelpChunk[] => {
    const text = sectionText(section.nodes)
    const opening = index === 0 ? `${meta.description} ${text}`.trim() : text
    if (!opening) return []
    return [
      {
        id: `${place.locale}/${place.slug}#${section.anchor}`,
        slug: place.slug,
        locale: place.locale,
        title: meta.title,
        heading: section.heading,
        anchor: section.anchor,
        keywords,
        text: opening
      }
    ]
  })

  return {
    article: {
      slug: place.slug,
      locale: place.locale,
      title: meta.title,
      description: meta.description,
      category: meta.help.category,
      order: meta.help.order,
      keywords: meta.help.keywords,
      related: meta.help.related,
      markdown
    },
    chunks
  }
}

function byPlace(a: HelpArticle, b: HelpArticle): number {
  const category = HELP_CATEGORY_IDS.indexOf(a.category) - HELP_CATEGORY_IDS.indexOf(b.category)
  return a.locale.localeCompare(b.locale) || category || a.order - b.order
}

/** The Help Center's search index, from its pages in both languages. */
export function buildHelpIndex(files: readonly HelpSourceFile[]): HelpIndexData {
  const read = files.filter((file) => helpPagePath(file.path)).map(readArticle)
  read.sort((a, b) => byPlace(a.article, b.article))
  return {
    version: 1,
    articles: read.map(({ article }) => article),
    chunks: read.flatMap(({ chunks }) => chunks)
  }
}

/** Problems with the set of pages: a page without its translation, or a link to no article. */
export function helpIndexProblems(index: HelpIndexData): string[] {
  const problems: string[] = []
  const slugs = (locale: HelpLocale) =>
    new Set(index.articles.filter((article) => article.locale === locale).map((a) => a.slug))
  const ar = slugs('ar')
  const en = slugs('en')
  for (const slug of ar) if (!en.has(slug)) problems.push(`help/${slug}.md has no en/help twin`)
  for (const slug of en) if (!ar.has(slug)) problems.push(`en/help/${slug}.md has no help twin`)
  for (const article of index.articles) {
    for (const related of article.related)
      if (!(article.locale === 'ar' ? ar : en).has(related))
        problems.push(`${article.locale}/${article.slug} relates to missing ${related}`)
    for (const [, target] of article.markdown.matchAll(/\]\(\.\/([a-z0-9-]+)(?:#[^)]*)?\)/g))
      if (target && !(article.locale === 'ar' ? ar : en).has(target))
        problems.push(`${article.locale}/${article.slug} links to missing ${target}`)
  }
  return problems
}

/** The generated module the app, the docs site and the AI endpoint read the index from. */
export function renderHelpIndexModule(index: HelpIndexData): string {
  return [
    '// Generated by `bun run generate:help-index` from packages/docs/help and packages/docs/en/help.',
    '// Do not edit; `bun run check:docs` fails when it is out of date.',
    '',
    `export const HELP_INDEX_JSON = ${JSON.stringify(JSON.stringify(index))}`,
    ''
  ].join('\n')
}
