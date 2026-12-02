import { fontNameFamily, parseFontName } from '#core/text/font/match/parse'

import type { Matrix, PDFFontInfo } from './text'

/**
 * A PDF font's face from its PostScript name, as PDFs name the fonts they embed:
 * `ABCDEF+OpenSans-SemiBoldItalic` is Open Sans at weight 600, italic.
 */
export interface PDFFontFace {
  family: string
  weight: number
  italic: boolean
}

/**
 * The face a PDF font's PostScript name gives, read as every font name is read
 * (`#core/text/font/match`); the font's own bold and black flags give a weight the name leaves out.
 */
export function parsePDFFontName(
  postScriptName: string,
  flags: { bold?: boolean; black?: boolean; italic?: boolean } = {}
): PDFFontFace {
  const parsed = parseFontName(postScriptName)
  let weight = parsed.weight ?? 400
  if (weight === 400 && flags.black) weight = 900
  else if (weight === 400 && flags.bold) weight = 700
  return {
    family: fontNameFamily(postScriptName) || parsed.name,
    weight,
    italic: parsed.italic || (flags.italic ?? false)
  }
}

/** The face and metrics pdf.js loaded a font with. */
export function fontInfo(font: unknown): PDFFontInfo {
  const info: PDFFontInfo = {
    face: null,
    fallback: 'sans-serif',
    fontMatrix: [0.001, 0, 0, 0.001, 0, 0],
    vertical: false
  }
  if (typeof font !== 'object' || font === null) return info
  const get = (key: string): unknown => Reflect.get(font, key)
  const fallback = get('fallbackName')
  if (typeof fallback === 'string' && fallback) info.fallback = fallback
  const matrix = get('fontMatrix')
  if (Array.isArray(matrix) && matrix.length === 6 && matrix[0] && matrix[3])
    info.fontMatrix = matrix as Matrix
  info.vertical = get('vertical') === true
  const name = get('name')
  if (typeof name === 'string' && name) {
    info.face = parsePDFFontName(name, {
      bold: get('bold') === true,
      black: get('black') === true,
      italic: get('italic') === true
    })
  }
  return info
}
