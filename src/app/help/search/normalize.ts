/**
 * Text normalization shared by the Help Center's index, its search box and its AI retrieval, so a
 * query matches however it is spelled: Arabic with or without diacritics, any alef form, taa
 * marbuta or haa, Arabic-Indic or Western digits, and English in any case.
 */

const ARABIC_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g
const TATWEEL = /ـ/g
const LATIN_MARKS = /[̀-ͯ]/g
const ARABIC_INDIC_ZERO = 0x0660
const EASTERN_ARABIC_INDIC_ZERO = 0x06f0
const TOKEN = /[\p{L}\p{N}]+/gu

/** Folds the letters Arabic writers use interchangeably into one form. */
const ARABIC_LETTERS: Record<string, string> = {
  أ: 'ا',
  إ: 'ا',
  آ: 'ا',
  ٱ: 'ا',
  ة: 'ه',
  ى: 'ي',
  ؤ: 'و',
  ئ: 'ي',
  ک: 'ك',
  ی: 'ي'
}

function foldDigit(char: string): string {
  const code = char.charCodeAt(0)
  if (code >= ARABIC_INDIC_ZERO && code <= ARABIC_INDIC_ZERO + 9)
    return String(code - ARABIC_INDIC_ZERO)
  if (code >= EASTERN_ARABIC_INDIC_ZERO && code <= EASTERN_ARABIC_INDIC_ZERO + 9)
    return String(code - EASTERN_ARABIC_INDIC_ZERO)
  return char
}

/** Lower-cased text with Arabic diacritics, tatweel and letter variants folded. */
export function normalizeHelpText(text: string): string {
  return text
    .normalize('NFKC')
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[؀-ۿ]/g, (char) => ARABIC_LETTERS[char] ?? foldDigit(char))
    .normalize('NFD')
    .replace(LATIN_MARKS, '')
    .normalize('NFC')
    .toLowerCase()
}

/** Words of already normalized text. */
export function helpTokens(text: string): string[] {
  return text.match(TOKEN) ?? []
}

const ARABIC = /[ء-ي]/
const ARABIC_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال']
const ARABIC_SUFFIXES = ['ات', 'ون', 'ين', 'ها', 'هم', 'ه']

/** A light Arabic stem: the definite article and common plural and pronoun endings come off. */
function arabicStem(word: string): string {
  let stem = word
  for (const prefix of ARABIC_PREFIXES) {
    if (stem.startsWith(prefix) && stem.length - prefix.length >= 2) {
      stem = stem.slice(prefix.length)
      break
    }
  }
  for (const suffix of ARABIC_SUFFIXES) {
    if (stem.endsWith(suffix) && stem.length - suffix.length >= 3) {
      stem = stem.slice(0, -suffix.length)
      break
    }
  }
  return stem
}

/** A light English stem: plurals and -ing/-ed endings come off. */
function englishStem(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`
  if (word.length > 4 && /(?:s|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3)
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2)
  return word
}

export function stemHelpTerm(term: string): string {
  return ARABIC.test(term) ? arabicStem(term) : englishStem(term)
}

/** Words a question is made of that say nothing about what it asks. */
const STOPWORDS = new Set(
  [
    'a',
    'an',
    'and',
    'are',
    'as',
    'at',
    'be',
    'can',
    'do',
    'does',
    'for',
    'from',
    'how',
    'i',
    'in',
    'into',
    'is',
    'it',
    'me',
    'my',
    'of',
    'on',
    'or',
    'the',
    'this',
    'that',
    'to',
    'what',
    'when',
    'where',
    'which',
    'why',
    'with',
    'you',
    'your',
    'كيف',
    'ماذا',
    'ما',
    'هل',
    'في',
    'من',
    'على',
    'الى',
    'إلى',
    'عن',
    'ان',
    'أن',
    'او',
    'أو',
    'و',
    'هذا',
    'هذه',
    'ذلك',
    'التي',
    'الذي',
    'مع',
    'عند',
    'اريد',
    'أريد',
    'يمكنني',
    'استطيع',
    'أستطيع',
    'لماذا',
    'متى',
    'اين',
    'أين',
    'هو',
    'هي',
    'لي',
    'كل'
  ].map(normalizeHelpText)
)

/** The index term for a raw word, or null for a word too common to search for. */
export function helpTerm(word: string): string | null {
  const normalized = normalizeHelpText(word)
  if (!normalized || STOPWORDS.has(normalized)) return null
  return stemHelpTerm(normalized)
}

/** Every index term of a text, in order. */
export function helpTerms(text: string): string[] {
  return helpTokens(normalizeHelpText(text)).flatMap((word) => {
    const term = helpTerm(word)
    return term ? [term] : []
  })
}
