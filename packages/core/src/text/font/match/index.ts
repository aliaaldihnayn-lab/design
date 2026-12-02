/**
 * Matching a requested font name against the names fonts carry. How names are read is in
 * `./parse`.
 */

import {
  fontNameSpelling,
  parseFontName,
  styleWordKind,
  type FontWidth,
  type ParsedFontName
} from '#core/text/font/match/parse'

/** How closely a name matched, best first. */
export type FontMatchKind = 'exact' | 'normalized' | 'family' | 'fuzzy'

const MATCH_RANK: Record<FontMatchKind, number> = { exact: 0, normalized: 1, family: 2, fuzzy: 3 }

/** The number of single-character edits between two spellings. */
function editDistance(a: string, b: string): number {
  if (a === b) return 0
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(
        (previous[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (previous[j - 1] ?? 0) + cost
      )
    }
    previous = current
  }
  return previous[b.length] ?? Math.max(a.length, b.length)
}

/**
 * Whether two families' core spellings differ only by a typo: one edit in eight letters or
 * more, two in fourteen, never in their digits or first letter, so "Arial" is not "Arimo" and
 * "Noto Sans" is not "Noto Serif".
 */
function nearSpelling(a: string, b: string): boolean {
  const shorter = Math.min(a.length, b.length)
  if (shorter < 8 || a[0] !== b[0]) return false
  if (a.replace(/\D/gu, '') !== b.replace(/\D/gu, '')) return false
  return editDistance(a, b) <= (shorter >= 14 ? 2 : 1)
}

/** How a requested family name matches one name a font gives its family, or null. */
export function compareFamilyNames(
  requested: ParsedFontName,
  candidate: ParsedFontName
): FontMatchKind | null {
  if (requested.name === candidate.name) return 'exact'
  if (fontNameSpelling(requested.name) === fontNameSpelling(candidate.name)) return 'normalized'
  // A family whose own name ends in a style word ("Arial Black", "Times New Roman") is matched
  // whole: its words, then only style words, so "Arial" never finds "Arial Black".
  if (candidate.style !== null) {
    const own = candidate.nameCoreWords
    const asked = requested.nameCoreWords
    const prefixed = own.every((word, index) => asked[index] === word)
    const rest = asked.slice(own.length)
    if (!prefixed || !rest.every((word) => styleWordKind(word, false) !== null)) return null
    return rest.length === 0 && requested.familyWords.length === own.length
      ? 'normalized'
      : 'family'
  }
  const requestedFamily = requested.familyWords.join('')
  const candidateFamily = candidate.familyWords.join('')
  if (requestedFamily && requestedFamily === candidateFamily) return 'normalized'
  const requestedCore = requested.coreWords.join('')
  const candidateCore = candidate.coreWords.join('')
  if (!requestedCore || !candidateCore) return null
  if (requestedCore === candidateCore) return 'family'
  if (requested.nameCoreWords.join('') === candidateCore) return 'family'
  return nearSpelling(requestedCore, candidateCore) ? 'fuzzy' : null
}

/** One face a font source has, by every name its font gives it. */
export interface NamedFontFace {
  /** The family it is loaded by. */
  family: string
  /** The style it is loaded by. */
  style: string
  weight: number
  italic: boolean
  /** Its family's other names: the typographic family, and its names in other languages. */
  familyNames?: readonly string[]
  /** Its full name ("Helvetica Neue LT Std 75 Bold"). */
  fullName?: string
  /** Its PostScript name ("HelveticaNeueLTStd-Bd"). */
  postscriptName?: string
}

/** A face found for a requested name, and how. */
export interface FontFaceMatch<T extends NamedFontFace> {
  face: T
  kind: FontMatchKind
  /** Whether the name named the face itself (its full or PostScript name), not only its family. */
  byFaceName: boolean
}

/** The face a request asks for: its weight, slant and width, and its style name if any. */
export interface RequestedFace {
  weight: number
  italic: boolean
  width: FontWidth | null
  /** The style name asked for, when it names more than a weight ("Book", "Condensed Bold"). */
  style: string | null
}

const DEFAULT_STYLES = new Set(['', 'regular', 'normal', 'roman', 'book', 'plain'])

/**
 * The face `family` and `style` ask for together. A style the text set wins; a text left at
 * Regular takes the weight and slant its family's name carries (`Arial-BoldMT`).
 */
export function requestedFace(
  family: string,
  style: string | undefined,
  parsedStyle: { weight: number; italic: boolean }
): RequestedFace {
  const parsed = parseFontName(family)
  const styleSpelling = (style ?? '').toLowerCase().replace(/[^a-z0-9]+/gu, '')
  const plain = DEFAULT_STYLES.has(styleSpelling)
  return {
    weight: plain && parsed.weight !== null ? parsed.weight : parsedStyle.weight,
    italic: parsedStyle.italic || parsed.italic,
    width: parsed.width,
    style: plain ? parsed.style : (style ?? null)
  }
}

function weightDistance(face: NamedFontFace, wanted: RequestedFace): number {
  return Math.abs(face.weight - wanted.weight)
}

function faceWidth(face: NamedFontFace): FontWidth | null {
  return parseFontName(`${face.fullName ?? ''} ${face.style}`).width
}

/**
 * The face of one family nearest to `wanted`: one its style name names, else the same slant and
 * width at the nearest weight, a lighter one on a tie.
 */
export function nearestNamedFace<T extends NamedFontFace>(
  faces: readonly T[],
  wanted: RequestedFace
): T | null {
  if (wanted.style) {
    const spelling = fontNameSpelling(wanted.style)
    const named = faces.filter((face) => fontNameSpelling(face.style) === spelling)
    const exact = named.find((face) => face.italic === wanted.italic) ?? named.at(0)
    if (exact) return exact
  }
  let best: T | null = null
  let bestScore = Infinity
  for (const face of faces) {
    const score =
      (face.italic === wanted.italic ? 0 : 10_000) +
      (faceWidth(face) === wanted.width ? 0 : 1_000) +
      weightDistance(face, wanted) * 2 +
      (face.weight > wanted.weight ? 1 : 0)
    if (score < bestScore) {
      best = face
      bestScore = score
    }
  }
  return best
}

/** Parsed names, kept per spelling while one catalogue is searched. */
class ParseCache {
  private readonly parsed = new Map<string, ParsedFontName>()

  get(name: string): ParsedFontName {
    let result = this.parsed.get(name)
    if (!result) {
      result = parseFontName(name)
      this.parsed.set(name, result)
    }
    return result
  }
}

/**
 * Finds the installed face a document's family and style name, by every name each face carries:
 * its family, typographic and localized family names first, then its full and PostScript names,
 * which pin the face itself. The best kind of match wins (exact, then the same spelling, then
 * the same family with another suffix, then a typo); within the matched family the face nearest
 * the weight, slant and width asked for is chosen. Null when no family is related.
 */
export class FontNameIndex<T extends NamedFontFace> {
  private readonly names = new ParseCache()
  private readonly byFamily = new Map<string, T[]>()

  constructor(faces: readonly T[]) {
    for (const face of faces) {
      const list = this.byFamily.get(face.family) ?? []
      list.push(face)
      this.byFamily.set(face.family, list)
    }
  }

  /** The faces of one family, by the name it is loaded by. */
  familyFaces(family: string): readonly T[] {
    return this.byFamily.get(family) ?? []
  }

  /** The families listed, by the names they are loaded by. */
  families(): string[] {
    return [...this.byFamily.keys()]
  }

  match(
    family: string,
    style?: string,
    parsedStyle: { weight: number; italic: boolean } = { weight: 400, italic: false }
  ): FontFaceMatch<T> | null {
    const requested = this.names.get(family)
    if (!requested.name) return null
    const wanted = requestedFace(family, style, parsedStyle)
    let best: { family: string; kind: FontMatchKind; pinned: T | null } | null = null
    const better = (kind: FontMatchKind, pinned: T | null) =>
      !best ||
      MATCH_RANK[kind] < MATCH_RANK[best.kind] ||
      (MATCH_RANK[kind] === MATCH_RANK[best.kind] && pinned !== null && best.pinned === null)

    for (const [name, faces] of this.byFamily) {
      for (const candidate of [name, ...(faces[0]?.familyNames ?? [])]) {
        const kind = compareFamilyNames(requested, this.names.get(candidate))
        if (kind && better(kind, null)) best = { family: name, kind, pinned: null }
      }
      for (const face of faces) {
        for (const faceName of [face.fullName, face.postscriptName]) {
          if (!faceName) continue
          const kind = compareFaceName(requested, faceName, this.names)
          if (kind && better(kind, face)) best = { family: name, kind, pinned: face }
        }
      }
    }
    if (!best) return null
    const found: { family: string; kind: FontMatchKind; pinned: T | null } = best
    // A face named outright is that face, unless the text set a style of its own.
    const plainStyle = DEFAULT_STYLES.has((style ?? '').toLowerCase().replace(/[^a-z]+/gu, ''))
    if (found.pinned && plainStyle) {
      return { face: found.pinned, kind: found.kind, byFaceName: true }
    }
    const face = nearestNamedFace(this.familyFaces(found.family), wanted)
    return face ? { face, kind: found.kind, byFaceName: false } : null
  }
}

/** How a requested name matches a face's full or PostScript name; only close matches count. */
function compareFaceName(
  requested: ParsedFontName,
  faceName: string,
  names: ParseCache
): FontMatchKind | null {
  if (requested.name === faceName) return 'exact'
  if (fontNameSpelling(requested.name) === fontNameSpelling(faceName)) return 'normalized'
  // A face's full name with its style words is no more than its family plus a face; its family
  // part matches as a family would, and the face is then chosen by weight.
  const parsed = names.get(faceName)
  if (requested.style !== null && parsed.style !== null) {
    const kind = compareFamilyNames(requested, parsed)
    if (
      kind &&
      kind !== 'fuzzy' &&
      parsed.weight === requested.weight &&
      parsed.italic === requested.italic &&
      parsed.width === requested.width
    )
      return kind === 'exact' ? 'normalized' : kind
  }
  return null
}

/**
 * The family among `families` that `name` names, as a provider's catalogue lists them, or null;
 * a typo counts only when `fuzzy` allows it.
 */
export function matchFontFamily(
  name: string,
  families: readonly string[],
  { fuzzy = true }: { fuzzy?: boolean } = {}
): { family: string; kind: FontMatchKind } | null {
  const requested = parseFontName(name)
  if (!requested.name) return null
  let best: { family: string; kind: FontMatchKind } | null = null
  for (const family of families) {
    const kind = compareFamilyNames(requested, parseFontName(family))
    if (!kind || (kind === 'fuzzy' && !fuzzy)) continue
    if (!best || MATCH_RANK[kind] < MATCH_RANK[best.kind]) best = { family, kind }
    if (kind === 'exact') break
  }
  return best
}
