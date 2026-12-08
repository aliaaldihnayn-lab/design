import type { HelpLocale } from './types.js'

/** The Help Center's sections, in the order its home page lists them. */
export const HELP_CATEGORIES = [
  { id: 'basics', ar: 'البدايات', en: 'Getting started' },
  { id: 'text', ar: 'النصوص والخطوط', en: 'Text and fonts' },
  { id: 'drawing', ar: 'الرسم والمتجهات', en: 'Drawing and vectors' },
  { id: 'photo', ar: 'تحرير الصور', en: 'Photo editing' },
  { id: 'print', ar: 'النشر والطباعة', en: 'Publishing and print' },
  { id: 'prototype', ar: 'النماذج التفاعلية', en: 'Prototyping' },
  { id: 'system', ar: 'نظام التصميم والمطوّرون', en: 'Design system and developers' },
  { id: 'files', ar: 'الملفات', en: 'Files' },
  { id: 'documents', ar: 'المستندات والتوقيعات', en: 'Documents and signatures' },
  { id: 'team', ar: 'التعاون', en: 'Collaboration' },
  { id: 'ai', ar: 'الذكاء الاصطناعي والأتمتة', en: 'AI and automation' },
  { id: 'app', ar: 'التثبيت وحل المشكلات', en: 'Install and troubleshooting' }
] as const

export type HelpCategoryId = (typeof HELP_CATEGORIES)[number]['id']

export const HELP_CATEGORY_IDS: readonly string[] = HELP_CATEGORIES.map((category) => category.id)

export function helpCategoryLabel(id: string, locale: HelpLocale): string {
  const category = HELP_CATEGORIES.find((entry) => entry.id === id)
  return category ? category[locale] : id
}
