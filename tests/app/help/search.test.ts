import { describe, expect, test } from 'bun:test'

import { HELP_INDEX_JSON } from '@/app/help/index/data.generated'
import { parseHelpIndex } from '@/app/help/index/parse'
import { createHelpSearch } from '@/app/help/search/engine'
import { helpTerms, normalizeHelpText } from '@/app/help/search/normalize'
import type { HelpLocale } from '@/app/help/types'

const search = createHelpSearch(parseHelpIndex(HELP_INDEX_JSON))

describe('Arabic normalization', () => {
  test('folds diacritics, tatweel, alef forms, taa marbuta and alef maqsura', () => {
    expect(normalizeHelpText('الطَّبَقَةُ')).toBe(normalizeHelpText('الطبقة'))
    expect(normalizeHelpText('طبـــقة')).toBe(normalizeHelpText('طبقة'))
    expect(normalizeHelpText('إضافة')).toBe(normalizeHelpText('اضافة'))
    expect(normalizeHelpText('أداة')).toBe(normalizeHelpText('اداه'))
    expect(normalizeHelpText('مستوى')).toBe(normalizeHelpText('مستوي'))
  })

  test('folds Arabic-Indic digits and Latin case', () => {
    expect(normalizeHelpText('صفحة ١٢')).toBe(normalizeHelpText('صفحه 12'))
    expect(normalizeHelpText('PDF/X')).toBe('pdf/x')
  })

  test('matches singular, plural and the definite article to one term', () => {
    expect(helpTerms('الطبقات')).toEqual(helpTerms('طبقة'))
    expect(helpTerms('layers')).toEqual(helpTerms('layer'))
  })

  test('drops question words', () => {
    expect(helpTerms('كيف أضيف طبقة')).toEqual(helpTerms('أضيف طبقة'))
    expect(helpTerms('how do I add a layer')).toEqual(helpTerms('add layer'))
  })
})

const RELEVANCE: [query: string, locale: HelpLocale, article: string][] = [
  ['missing font', 'en', 'fonts'],
  ['الخطوط المفقودة', 'ar', 'fonts'],
  ['خطّ مفقود', 'ar', 'fonts'],
  ['search layers', 'en', 'layers-panel'],
  ['ابحث في الطبقات', 'ar', 'layers-panel'],
  ['تصفية الطبقات حسب النوع', 'ar', 'layers-panel'],
  ['layer not visible', 'en', 'troubleshooting'],
  ['shortcuts on an arabic keyboard', 'en', 'shortcuts'],
  ['اختصارات لوحة المفاتيح', 'ar', 'shortcuts'],
  ['bleed', 'en', 'print'],
  ['داي كت', 'ar', 'print'],
  ['remove background', 'en', 'photo-adjustments'],
  ['إزالة الخلفية', 'ar', 'photo-adjustments'],
  ['master page', 'en', 'publisher'],
  ['ترقيم الصفحات', 'ar', 'publisher'],
  ['track changes', 'en', 'document-editor'],
  ['تعقب التغييرات', 'ar', 'document-editor'],
  ['sign a pdf', 'en', 'signatures'],
  ['room link', 'en', 'collaboration'],
  ['jira', 'en', 'user-stories'],
  ['قصص المستخدم', 'ar', 'user-stories'],
  ['mcp server', 'en', 'ai-mcp-cli'],
  ['install on windows', 'en', 'install-and-updates'],
  ['shape builder', 'en', 'shape-builder'],
  ['التواء', 'ar', 'distort-paths'],
  ['image trace', 'en', 'image-trace'],
  ['dark mode variables', 'en', 'variables'],
  ['smart animate', 'en', 'prototyping'],
  ['export pdf cmyk', 'en', 'print'],
  ['تحديد المتشابه', 'ar', 'selection'],
  ['brush eraser', 'en', 'photo-painting'],
  ['build design system', 'en', 'design-system'],
  ['محرر المستندات وورد', 'ar', 'document-editor'],
  ['version history restore', 'en', 'version-history']
]

describe('help search relevance', () => {
  test.each(RELEVANCE)('%p (%s) finds %s first', (query, locale, slug) => {
    expect(search.search(query, { locale })[0]?.slug).toBe(slug)
  })

  test('finds an article from its first letters, as typed', () => {
    expect(search.search('shape buil', { locale: 'en' })[0]?.slug).toBe('shape-builder')
  })

  test('keeps results in the asked language', () => {
    for (const hit of search.search('fonts', { locale: 'ar' })) expect(hit.locale).toBe('ar')
  })

  test('finds nothing for an unrelated question', () => {
    expect(search.search('zzzqqq', { locale: 'en' })).toEqual([])
  })

  test('retrieves passages from more than one article for an answer', () => {
    const passages = search.retrieve('missing fonts replace', { locale: 'en' })
    expect(passages.length).toBeGreaterThan(1)
    expect(passages[0]?.chunk.slug).toBe('fonts')
  })
})
