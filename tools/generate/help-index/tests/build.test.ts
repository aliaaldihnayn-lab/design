import { describe, expect, test } from 'bun:test'

import {
  buildHelpIndex,
  headingAnchor,
  helpIndexProblems,
  helpPagePath
} from '#help-index/build'
import { readHelpSources } from '#help-index/files'

import { resolveWorkspaceRoot } from '@lawha/package-artifacts-tools'

import { HELP_INDEX_JSON } from '@/app/help/index/data.generated'

const root = await resolveWorkspaceRoot(import.meta.dir)
const sources = readHelpSources(root)
const index = buildHelpIndex(sources)

const article = (path: string, frontmatter: string, body: string) => ({
  path,
  source: `---\n${frontmatter}\n---\n\n${body}`
})

const EN_FRONTMATTER = [
  'title: Fonts',
  'description: Fonts help.',
  'layout: help',
  'help:',
  '  category: text',
  '  order: 2',
  '  keywords: [font]',
  '  related: []'
].join('\n')

describe('help index build', () => {
  test('indexes every help page of the docs site in both languages', () => {
    const pages = sources.filter((file) => helpPagePath(file.path))
    expect(index.articles).toHaveLength(pages.length)
    for (const file of pages) {
      const place = helpPagePath(file.path)
      expect(index.articles.some((a) => a.locale === place?.locale && a.slug === place.slug)).toBe(
        true
      )
      expect(index.chunks.some((c) => c.locale === place?.locale && c.slug === place.slug)).toBe(
        true
      )
    }
  })

  test('has an Arabic and an English page for every article, and no dangling links', () => {
    expect(helpIndexProblems(index)).toEqual([])
  })

  test('the generated module is up to date', () => {
    expect(HELP_INDEX_JSON).toBe(JSON.stringify(index))
  })

  test('splits an article into a chunk per section with VitePress anchors', () => {
    const built = buildHelpIndex([
      article(
        'en/help/fonts.md',
        EN_FRONTMATTER,
        '# Fonts\n\nIntro.\n\n## Replace missing fonts\n\nUse **Replace**.\n\n::: info Note\nSoon.\n:::\n'
      )
    ])
    expect(built.chunks.map((chunk) => chunk.anchor)).toEqual(['', 'replace-missing-fonts'])
    expect(built.chunks[1]?.text).toContain('Use Replace')
    expect(built.articles[0]?.markdown).toContain('> **Note**')
  })

  test('keeps Arabic headings in anchors as VitePress does', () => {
    expect(headingAnchor('استبدال الخطوط المفقودة')).toBe('استبدال-الخطوط-المفقودة')
  })

  test('rejects an Arabic page without dir: rtl', () => {
    expect(() =>
      buildHelpIndex([article('help/fonts.md', EN_FRONTMATTER, '# الخطوط\n\nنص.')])
    ).toThrow('dir: rtl')
  })
})
