import type { SceneGraph } from '@lawha/scene-graph'

import { fontManager } from '#core/text/font/manager'

import { renderPagesToPDFDetailed, type PDFExportOptions, type PDFExportResult } from './export'
import { PDFGlyphText } from './glyph-text'
import type { PDFPageSpec } from './plan'
import { pdfFontFaces, preparePagesForPDF, preparePDFFonts, withPDFTextLayout } from './prepare'

export interface PDFDocumentOptions {
  /** Embed the font files the text uses; without them, text uses standard PDF fonts. */
  embedFonts: boolean
  /** Lay the pages out first, as pages other than the open one have no layout yet. */
  layOutPages?: boolean
  title?: string
  /** Page content left uncompressed and pages composed on their sheets, for print export. */
  print?: Pick<PDFExportOptions, 'compress' | 'composePage'>
  /** Pauses, cancellation and progress for a long export (`PDFExportOptions`). */
  steps?: PDFExportSteps
}

/** How a long PDF export gives the host turns, stops, and reports how far it got. */
export type PDFExportSteps = Pick<PDFExportOptions, 'pause' | 'signal' | 'progress'>

/**
 * A PDF of the pages as the canvas draws them: the fonts their text uses loaded, and each
 * paragraph broken into the lines the canvas breaks it into. Null when no page shows anything.
 */
export async function exportPDFDocument(
  graph: SceneGraph,
  specs: readonly PDFPageSpec[],
  options: PDFDocumentOptions
): Promise<PDFExportResult | null> {
  const status = options.layOutPages
    ? await preparePagesForPDF(graph, specs)
    : await preparePDFFonts(graph, specs)
  const fonts = options.embedFonts ? pdfFontFaces(status) : undefined
  return withPDFTextLayout((textLayout, imageAdjust, place) =>
    renderPagesToPDFDetailed(graph, specs, {
      fonts,
      textLayout,
      imageAdjust,
      // Text set in embedded fonts is drawn glyph by glyph as the canvas lays it out.
      glyphText: options.embedFonts && place ? new PDFGlyphText(place) : undefined,
      fallbackFile: (family, style, file) =>
        file === 0
          ? fontManager.loadedData(family, style)
          : (fontManager.shardData(family, style)[file - 1] ?? null),
      title: options.title,
      ...options.print,
      ...options.steps
    })
  )
}
