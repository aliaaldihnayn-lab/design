import { matchFontFamily } from '#core/text/font/match'
import { fontTableView } from '#core/text/font/variation'

/**
 * An open font drawn in place of a family nobody may ship, sized and set in that family's line
 * box so text wraps and stacks as it does in it. The document keeps the family's own name, so the
 * real font draws it wherever it is installed.
 */
export interface FontStandIn {
  /** The open family drawn in its place, as the font status names it. */
  family: string
  /** The bundled file that draws it. */
  file: string
  /** How much larger it is drawn, so its letters take the widths the family's do. */
  scale: number
  /** The family's line box above and below the baseline, in ems. */
  ascent: number
  descent: number
  /**
   * An open family drawn to the same widths and line box, fetched from the web font providers
   * first; the bundled file stands in when it cannot be fetched.
   */
  metricCompatible?: string
  /**
   * An open family of the same design but its own widths, fetched first when no family drawn to
   * the same metrics exists ("Jost" for Futura); the bundled file stands in when it cannot be.
   */
  similar?: string
}

/** Inter, bundled, made to an Office family's widths (`scale`) and Windows line box. */
function interFor(
  scale: number,
  ascent: number,
  descent: number,
  metricCompatible?: string
): FontStandIn {
  return {
    family: 'Inter',
    file: '/InterVariable.ttf',
    scale,
    ascent,
    descent,
    ...(metricCompatible ? { metricCompatible } : {})
  }
}

/**
 * A commercial family an open family of its design draws, else bundled Inter as it is: its widths
 * are not the family's, so no line box is made for it.
 */
function similarTo(similar: string): FontStandIn {
  return { family: 'Inter', file: '/InterVariable.ttf', scale: 1, ascent: 0, descent: 0, similar }
}

/** An Arabic family an open Arabic family draws, else the bundled Noto Naskh Arabic as it is. */
function arabicSimilarTo(similar: string): FontStandIn {
  return {
    ...similarTo(similar),
    family: 'Noto Naskh Arabic',
    file: '/NotoNaskhArabic-Regular.ttf'
  }
}

/**
 * Families drawn by a stand-in when they are not installed. FigJam's "Cute" typeface is Figma
 * Hand, which OH no Type licensed for Figma's own products only. Measured in Figma on 2026-11-01
 * against 25 open handwriting fonts, Caveat is the nearest: drawn 1.69 times larger its lines
 * take Figma Hand's widths, and Figma Hand's line box is 1.38 em, 1.02 of it above the baseline.
 */
export const FONT_STAND_INS: Readonly<Record<string, FontStandIn>> = {
  'Figma Hand': {
    family: 'Caveat',
    file: '/CaveatVariable.woff2',
    scale: 1.69,
    ascent: 1.02,
    descent: 0.36
  },
  // Office's theme and default fonts, which decks, documents and charts name but only Windows and
  // Office may ship. Where an open family was drawn to their metrics (Carlito for Calibri and so
  // on), it is fetched; otherwise, or offline, Inter is drawn at roughly the family's average
  // width (from the families' published metrics) in its Windows line box.
  Calibri: interFor(0.88, 0.952, 0.269, 'Carlito'),
  'Calibri Light': interFor(0.88, 0.952, 0.269, 'Carlito'),
  Cambria: interFor(0.92, 0.95, 0.222, 'Caladea'),
  Arial: interFor(0.95, 0.905, 0.212, 'Arimo'),
  'Times New Roman': interFor(0.85, 0.891, 0.216, 'Tinos'),
  'Courier New': interFor(1.07, 0.833, 0.3, 'Cousine'),
  Georgia: interFor(0.98, 0.917, 0.219, 'Gelasio'),
  Aptos: interFor(0.93, 0.939, 0.3),
  'Segoe UI': interFor(0.95, 1.079, 0.25),
  // Commercial families no free source serves. Liberation Sans, as Arimo, was drawn to Arial's
  // widths, which are Helvetica's; Helvetica Neue's are within a few percent of them. The rest
  // are drawn by an open family of the same design at its own widths.
  Helvetica: interFor(0.95, 0.77, 0.23, 'Arimo'),
  'Helvetica Neue': interFor(0.95, 0.952, 0.213, 'Arimo'),
  Futura: similarTo('Jost'),
  Avenir: similarTo('Nunito Sans'),
  'Avenir Next': similarTo('Nunito Sans'),
  Gotham: similarTo('Montserrat'),
  'Proxima Nova': similarTo('Montserrat'),
  'Myriad Pro': similarTo('Source Sans 3'),
  'SF Pro': similarTo('Inter'),
  'San Francisco': similarTo('Inter'),
  'GE SS Two': arabicSimilarTo('Noto Kufi Arabic'),
  'DIN Next LT Arabic': arabicSimilarTo('Noto Kufi Arabic'),
  '29LT Bukra': arabicSimilarTo('Tajawal')
}

const STAND_IN_FAMILIES = Object.keys(FONT_STAND_INS)

/**
 * The stand-in that draws `family` when it is missing, if it has one, however its name is
 * written: "ArialMT", "Helvetica Neue LT Std" and "HelveticaNeue-Bold" find theirs. Only a name
 * of the same family counts, never a typo of another.
 */
export function fontStandIn(family: string): FontStandIn | null {
  if (Object.hasOwn(FONT_STAND_INS, family)) return FONT_STAND_INS[family] ?? null
  const match = matchFontFamily(family, STAND_IN_FAMILIES, { fuzzy: false })
  return match ? (FONT_STAND_INS[match.family] ?? null) : null
}

/**
 * `font` (an sfnt file) made to draw as `standIn` asks: a smaller em, so every glyph, advance and
 * kerning value is `scale` times larger at the same font size, and the family's ascent and descent
 * in all three places fonts give them, with no line gap. The outlines stay as they are. `null` when
 * `font` is not a font, as a host that answers a missing file with a page would give.
 */
export function standInFont(font: ArrayBuffer, standIn: FontStandIn): ArrayBuffer | null {
  const data = font.slice(0)
  const head = fontTableView(data, 'head')
  const hhea = fontTableView(data, 'hhea')
  // The fields read and written: the em in `head`, the line metrics in `hhea`.
  if (!head || !hhea || head.byteLength < 20 || hhea.byteLength < 10) return null
  const unitsPerEm = Math.round(head.getUint16(18) / standIn.scale)
  const ascent = Math.round(standIn.ascent * unitsPerEm)
  const descent = Math.round(standIn.descent * unitsPerEm)
  head.setUint16(18, unitsPerEm)
  hhea.setInt16(4, ascent)
  hhea.setInt16(6, -descent)
  hhea.setInt16(8, 0)
  const os2 = fontTableView(data, 'OS/2')
  if (os2 && os2.byteLength >= 78) {
    os2.setInt16(68, ascent)
    os2.setInt16(70, -descent)
    os2.setInt16(72, 0)
    os2.setUint16(74, ascent)
    os2.setUint16(76, descent)
  }
  return data
}
