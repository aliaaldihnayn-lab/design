import type { HelpLocale } from '../types.js'

const ARABIC_LETTER = /[؀-ۿݐ-ݿࢠ-ࣿ]/gu
const LATIN_LETTER = /[A-Za-z]/g

/** The language a question is written in: Arabic when it has more Arabic letters than Latin. */
export function questionLanguage(question: string, fallback: HelpLocale = 'en'): HelpLocale {
  const arabic = question.match(ARABIC_LETTER)?.length ?? 0
  const latin = question.match(LATIN_LETTER)?.length ?? 0
  if (arabic === 0 && latin === 0) return fallback
  return arabic >= latin ? 'ar' : 'en'
}
