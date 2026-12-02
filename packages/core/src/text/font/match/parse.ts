/**
 * One way of reading font names, whoever wrote them: a document's family ("Helvetica Neue LT"),
 * an installed font's own names ("HelveticaNeueLT", its full and PostScript names, its Arabic
 * name), a PostScript name a PDF or PSD embeds ("ABCDEF+HelveticaNeueLTStd-BdCn"), or a provider's
 * catalogue. Names are compared by their words, not their spelling, and a face is found by the
 * weight, slant and width its style words name. Unrelated families never match.
 */

export type FontWidth = 'condensed' | 'extended'

/** What a font name says: its family's words and the face its style words name. */
export interface ParsedFontName {
  /** The name without a PDF subset tag, quotes, or a hidden-font dot. */
  name: string
  /** The family's words as written, spaced: "Helvetica Neue LT Std". */
  family: string
  /** The family's words in lower case, camelCase split, without the weight and slant words. */
  familyWords: string[]
  /** The family's words without vendor or format suffixes (LT, Std, Pro, MT) or width words. */
  coreWords: string[]
  /**
   * The core words with any style words its family's name ends in, for a family whose name ends
   * in one: "Times New Roman", "Arial Black".
   */
  nameCoreWords: string[]
  /** The weight its style words name, if any. */
  weight: number | null
  italic: boolean
  width: FontWidth | null
  /** Its style words as written ("Bold Condensed", "75 Bold"), or null. */
  style: string | null
}

/** Weight words, as fonts and PostScript names abbreviate them. */
const WEIGHT_WORDS: Readonly<Record<string, number>> = {
  hairline: 100,
  thin: 100,
  th: 100,
  extrathin: 100,
  ultrathin: 100,
  extralight: 200,
  ultralight: 200,
  xlight: 200,
  xlt: 200,
  ul: 200,
  el: 200,
  light: 300,
  lt: 300,
  lgt: 300,
  lght: 300,
  regular: 400,
  normal: 400,
  book: 400,
  roman: 400,
  plain: 400,
  rg: 400,
  reg: 400,
  rmn: 400,
  medium: 500,
  md: 500,
  med: 500,
  semibold: 600,
  demibold: 600,
  demi: 600,
  sb: 600,
  sbd: 600,
  smbd: 600,
  bold: 700,
  bd: 700,
  bld: 700,
  extrabold: 800,
  ultrabold: 800,
  xbold: 800,
  xbd: 800,
  eb: 800,
  heavy: 900,
  hv: 900,
  hvy: 900,
  black: 900,
  blk: 900
}

/** Words that only ever name a weight in a style (an abbreviation like "Lt" can be a family's). */
const FULL_WEIGHT_WORDS = new Set([
  'hairline',
  'thin',
  'extrathin',
  'ultrathin',
  'extralight',
  'ultralight',
  'light',
  'regular',
  'normal',
  'book',
  'roman',
  'medium',
  'semibold',
  'demibold',
  'bold',
  'extrabold',
  'ultrabold',
  'heavy',
  'black'
])

const SLANT_WORDS = new Set([
  'italic',
  'oblique',
  'it',
  'ital',
  'obl',
  'ita',
  'slanted',
  'inclined'
])
const FULL_SLANT_WORDS = new Set(['italic', 'oblique'])

const WIDTH_WORDS: Readonly<Record<string, FontWidth>> = {
  condensed: 'condensed',
  cond: 'condensed',
  cn: 'condensed',
  cnd: 'condensed',
  narrow: 'condensed',
  compressed: 'condensed',
  compact: 'condensed',
  extended: 'extended',
  ext: 'extended',
  ex: 'extended',
  expanded: 'extended',
  wide: 'extended'
}
const FULL_WIDTH_WORDS = new Set(['condensed', 'narrow', 'compressed', 'extended', 'expanded'])

/** Prefixes that join the next weight word: "Extra Bold", "Semi Bold", "Ultra Light". */
const WEIGHT_PREFIXES = new Set(['extra', 'ultra', 'semi', 'demi', 'x'])

/**
 * Words a foundry or format adds to a family's name that do not change its design: Linotype's
 * LT, Adobe's Std and Pro, Monotype's MT and PSMT, OpenType's OT, variable fonts' VF.
 */
const SUFFIX_WORDS = new Set([
  'lt',
  'linotype',
  'std',
  'pro',
  'mt',
  'ps',
  'psmt',
  'ot',
  'otf',
  'tt',
  'ttf',
  'com',
  'variable',
  'vf',
  'web',
  'w'
])

/** Optical sizes of one design, published as families of their own: "SF Pro Text". */
const OPTICAL_WORDS = new Set([
  'text',
  'display',
  'caption',
  'micro',
  'deck',
  'headline',
  'subhead'
])

/** Hidden or abbreviated names of families, by their spelling, and the family they name. */
const FAMILY_ALIASES: Readonly<Record<string, string>> = {
  sfns: 'SF Pro',
  sfnstext: 'SF Pro Text',
  sfnsdisplay: 'SF Pro Display',
  sfnsrounded: 'SF Pro Rounded',
  sfui: 'SF Pro',
  sfuitext: 'SF Pro Text',
  sfuidisplay: 'SF Pro Display',
  sfcompact: 'SF Compact',
  timesroman: 'Times'
}

/** Families whose own names end in a style word, which stays part of the family. */
const STYLED_FAMILIES = new Set([
  'timesnewroman',
  'arialblack',
  'arialnarrow',
  'franklingothicbook',
  'franklingothicmedium',
  'franklingothicdemi',
  'franklingothicheavy',
  'segoeuiblack',
  'segoeuilight',
  'segoeuisemibold',
  'segoeuisemilight',
  'gillsansultrabold'
])

/** The first family of a CSS font stack: `"Helvetica Neue", Arial, sans-serif`. */
function firstStackFamily(name: string): string {
  if (!/["']|,\s/u.test(name)) return name
  const first = name.split(',')[0] ?? name
  return first.trim().replace(/^["']|["']$/gu, '')
}

/** A font name as written, without what only a file or stylesheet adds to it. */
export function cleanFontName(name: string): string {
  return (
    firstStackFamily(name.trim())
      // A PDF names an embedded subset with a six-letter tag: `ABCDEF+OpenSans-SemiBold`.
      .replace(/^[A-Z]{6}\+/u, '')
      // Apple hides its system fonts behind a dot: `.SFNS`, `.SF NS Text`.
      .replace(/^\./u, '')
      .trim()
  )
}

/** Lower case, letters and digits only, in any script: "Helvetica Neue LT" is "helveticaneuelt". */
export function fontNameSpelling(name: string): string {
  return cleanFontName(name)
    .toLocaleLowerCase('en-US')
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

const ASCII = /^[ -~]+$/u

/**
 * The words of one part of a name, split at spaces, hyphens and underscores, and an ASCII word
 * also at its capitals and digits: `HelveticaNeueLTStd` is Helvetica Neue LT Std, `29LTBukra` is
 * 29 LT Bukra, `W3` stays one word. Words in other scripts stay whole.
 */
function writtenWords(part: string): string[] {
  const result: string[] = []
  for (const chunk of part.split(/[\s_\-.,]+/u)) {
    if (!chunk) continue
    if (!ASCII.test(chunk)) result.push(chunk)
    else result.push(...(chunk.match(/W\d(?!\d)|[A-Z]+(?![a-z])|[A-Z]?[a-z]+|\d+/gu) ?? []))
  }
  return result
}

/** The words of a PostScript name's style part, where "LT" in capitals is Linotype, not Light. */
function styleWordsOf(part: string): string[] {
  return writtenWords(part).map((word) => (word === 'LT' ? LINOTYPE : word.toLowerCase()))
}

const LINOTYPE = 'linotype'

/**
 * Linotype's two-digit style numbers (Helvetica, Univers, Frutiger): the tens name the weight
 * (45 Light, 55 Roman, 75 Bold), the units the width and slant (6 italic, 7 condensed, 8 condensed
 * italic, 3 extended).
 */
const LINOTYPE_WIDTHS: Readonly<Record<number, FontWidth>> = {
  3: 'extended',
  4: 'extended',
  7: 'condensed',
  8: 'condensed'
}

function linotypeStyle(word: string): { weight: number; italic: boolean; width: FontWidth | null } {
  const tens = Number(word[0])
  const units = Number(word[1])
  const weights = [0, 100, 100, 200, 300, 400, 500, 700, 800, 900]
  return {
    weight: weights[tens] ?? 400,
    italic: units === 6 || units === 8 || units === 4,
    width: LINOTYPE_WIDTHS[units] ?? null
  }
}

interface StyleRead {
  weight: number | null
  italic: boolean
  width: FontWidth | null
}

type StyleWordKind = 'weight' | 'slant' | 'width' | 'number' | 'japanese' | 'suffix'

/**
 * The kind of style `word` is, where `abbreviations` allows "Bd" or "It" (a PostScript name's
 * style part) or only whole words (the end of a family's name, where "LT" is Linotype's).
 */
export function styleWordKind(word: string, abbreviations: boolean): StyleWordKind | null {
  if (abbreviations ? word in WEIGHT_WORDS : FULL_WEIGHT_WORDS.has(word)) return 'weight'
  if (abbreviations ? SLANT_WORDS.has(word) : FULL_SLANT_WORDS.has(word)) return 'slant'
  if (abbreviations ? word in WIDTH_WORDS : FULL_WIDTH_WORDS.has(word)) return 'width'
  if (/^[1-9]\d$/u.test(word)) return 'number'
  if (/^w[1-9]$/u.test(word)) return 'japanese'
  if (/^[1-9]00$/u.test(word)) return 'number'
  if (abbreviations && SUFFIX_WORDS.has(word)) return 'suffix'
  return null
}

/** Reads the weight, slant and width of style words; `words` must all be style words. */
function readStyle(styleWords: readonly string[]): StyleRead {
  let weight: number | null = null
  let italic = false
  let width: FontWidth | null = null
  for (let index = 0; index < styleWords.length; index++) {
    const word = styleWords[index] ?? ''
    const next = styleWords[index + 1]
    if (WEIGHT_PREFIXES.has(word) && index + 1 < styleWords.length) {
      const joined = `${word === 'x' ? 'extra' : word}${next}`
      if (joined in WEIGHT_WORDS) {
        weight = WEIGHT_WORDS[joined] ?? weight
        index++
        continue
      }
    }
    if (word in WEIGHT_WORDS) weight = WEIGHT_WORDS[word] ?? weight
    else if (SLANT_WORDS.has(word)) italic = true
    else if (word in WIDTH_WORDS) width = WIDTH_WORDS[word] ?? width
    else if (/^w[1-9]$/u.test(word)) weight = Number(word[1]) * 100
    else if (/^[1-9]00$/u.test(word)) weight = Number(word)
    else if (/^[1-9]\d$/u.test(word)) {
      const numbered = linotypeStyle(word)
      weight = numbered.weight
      italic ||= numbered.italic
      width = numbered.width ?? width
    }
  }
  return { weight, italic, width }
}

/**
 * How many words at the end of a family's name are style words, which `Helvetica Neue LT Std 75
 * Bold` and `Open Sans SemiBold Italic` carry; a number counts only after a word of the family.
 */
function trailingStyleCount(familyWords: readonly string[]): number {
  let count = 0
  for (let index = familyWords.length - 1; index > 0; index--) {
    const word = familyWords[index] ?? ''
    const kind = styleWordKind(word, false)
    const prefix = WEIGHT_PREFIXES.has(word) && count > 0
    if (!kind && !prefix) break
    count++
  }
  return count
}

/** Words a family's name is made of that a font may add or leave out. */
function coreWords(familyWords: readonly string[]): string[] {
  const core = familyWords.filter(
    (word, index) =>
      index === 0 ||
      (!SUFFIX_WORDS.has(word) &&
        !OPTICAL_WORDS.has(word) &&
        !/^w0\d$/u.test(word) &&
        !(word in WIDTH_WORDS))
  )
  return core.length > 0 ? core : [...familyWords]
}

/**
 * Splits `name` into its family and the face its style words name. A PostScript name keeps its
 * style after a hyphen (`HelveticaNeueLTStd-BdCn`), and its abbreviations count; a family name
 * keeps whole style words at its end (`Helvetica Neue LT Std 75 Bold`).
 */
export function parseFontName(name: string): ParsedFontName {
  const cleaned = cleanFontName(name)
  const [familyPart, stylePart] = splitPostScriptName(cleaned)

  let written = writtenWords(familyPart)
  const alias = FAMILY_ALIASES[written.join('').toLowerCase()]
  if (alias) written = writtenWords(alias)
  const family = written.map((word) => word.toLocaleLowerCase('en-US'))
  const partStyle = styleWordsOf(stylePart)
  // A style written onto the family itself: `ArialBoldItalic`, `FreeSerifBold`, `ArialMT`.
  let trailing = trailingStyleCount(family)
  if (trailing === family.length) trailing = 0
  let end = family.length - trailing
  for (let length = family.length; length > end; length--) {
    if (STYLED_FAMILIES.has(family.slice(0, length).join(''))) end = length
  }
  // A width word stays part of the family's name ("Open Sans Condensed" is a family of its own),
  // and still says which width of a family that has several is asked for.
  const kept = family.map((word, index) => index < end || FULL_WIDTH_WORDS.has(word))
  const familyWords = family.filter((_, index) => kept[index])
  const styleWords = [
    ...family.slice(end),
    ...partStyle.filter((word) => styleWordKind(word, true) !== 'suffix')
  ]
  const style = readStyle(styleWords)
  const familyWidth =
    familyWords.filter((word) => FULL_WIDTH_WORDS.has(word)).map((word) => WIDTH_WORDS[word])[0] ??
    null
  const styleText = [
    ...written.slice(end).filter((_, index) => !kept[end + index]),
    ...writtenWords(stylePart)
  ]
  return {
    name: cleaned,
    family: written.filter((_, index) => kept[index]).join(' '),
    familyWords,
    coreWords: coreWords(familyWords),
    nameCoreWords: coreWords(family),
    weight: style.weight,
    italic: style.italic,
    width: style.width ?? familyWidth,
    style: styleText.length > 0 ? styleText.join(' ') : null
  }
}

/**
 * A PostScript name's family and style parts: the name to the first hyphen after which every
 * word is a style word (`HelveticaNeueLTStd-BdCn`); a name with spaces, or whose hyphens only
 * part its family's words (`Helvetica-Neue-LT`), is all family.
 */
function splitPostScriptName(name: string): [string, string] {
  if (/\s/u.test(name)) return [name, '']
  for (let index = name.indexOf('-'); index > 0; index = name.indexOf('-', index + 1)) {
    const kinds = styleWordsOf(name.slice(index + 1)).map((word) => styleWordKind(word, true))
    if (kinds.some((kind) => kind !== 'suffix') && kinds.every((kind) => kind !== null))
      return [name.slice(0, index), name.slice(index + 1)]
  }
  return [name, '']
}

/** Words only a font file's name adds, never its family's: `ArialMT`, `InterVariable`. */
const FORMAT_WORDS = new Set(['mt', 'ps', 'psmt', 'vf', 'variable', 'ot', 'tt'])

/**
 * The family a font name names, spelled with spaces and without what only a file's name adds:
 * `OpenSans-SemiBold` is "Open Sans", `ArialMT` is "Arial", `InterVariable` is "Inter".
 */
export function fontNameFamily(name: string): string {
  const parsed = parseFontName(name)
  // A family that already has spaces keeps its own spelling of its words.
  const spaced = parsed.name.split(/\s+/u).slice(0, parsed.familyWords.length)
  const written =
    /\s/u.test(parsed.name) && fontNameSpelling(spaced.join('')) === parsed.familyWords.join('')
      ? spaced
      : parsed.family.split(' ')
  let end = written.length
  while (end > 1 && FORMAT_WORDS.has((written[end - 1] ?? '').toLowerCase())) end--
  return written.slice(0, end).join(' ')
}
