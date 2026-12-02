/** Arabic harakat, Quranic marks, superscript alef, and tatweel, which names may or may not carry. */
const ARABIC_MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/gu
const ARABIC_ALEFS = /[آأإٱ]/gu

/**
 * A layer name as the filter compares it: compatibility-normalised and lower-cased, with Arabic
 * diacritics and tatweel dropped and hamza'd alefs and alef maqsura folded, so "مُحمّد" finds
 * "محمد" and "إعلان" finds "اعلان".
 */
export function normalizeLayerName(name: string): string {
  return name
    .normalize('NFKC')
    .replace(ARABIC_MARKS, '')
    .replace(ARABIC_ALEFS, 'ا')
    .replaceAll('ى', 'ي')
    .toLocaleLowerCase()
}

export type LayerNameMatcher =
  | { ok: true; test: ((name: string, normalized: string) => boolean) | null }
  | { ok: false; error: string }

/**
 * How a name query matches: none when empty, a substring of the normalised name, or a regular
 * expression over the name as written, case-insensitive and Unicode-aware.
 */
export function layerNameMatcher(query: string, regex: boolean): LayerNameMatcher {
  if (query.trim() === '') return { ok: true, test: null }
  if (!regex) {
    const needle = normalizeLayerName(query.trim())
    return { ok: true, test: (_name, normalized) => normalized.includes(needle) }
  }
  try {
    const pattern = new RegExp(query, 'iu')
    return { ok: true, test: (name) => pattern.test(name.normalize('NFC')) }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}
