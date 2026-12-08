import { groupBy } from 'es-toolkit'
import { fromUint8Array } from 'js-base64'
import { filename } from 'pathe/utils'

import { selectionToJSX } from '@lawha/design-jsx'
import { isDrawIOExportFileName } from '@lawha/drawio'
import {
  buildPenGraph,
  isDataURL,
  parsePenDocument,
  penAssets,
  type PenIconRequest,
  type PenIconSource,
  writePenDocument
} from '@lawha/pen'
import type { DocumentKind, SceneGraph } from '@lawha/scene-graph'
import { imageMimeType } from '@lawha/scene-graph/images'

import { defaultIcons, drawIcon, type IconData, type IconProvider } from '#core/icons'
import { layoutAuthoredNodes } from '#core/layout'

import type { DrawIOExportTarget } from './formats/drawio/export'
import { exportFigFile, parseFigFile } from './formats/fig'
import { publicationPDFPages } from './formats/pdf/plan'
import type { PDFPrintOptions } from './formats/pdf/print'
import type { PPTXExportOptions } from './formats/pptx'
import { headlessRenderNodes, renderNodesToImage, type RasterExportFormat } from './formats/raster'
import { storiesCSVFormat, storiesMarkdownFormat } from './formats/stories'
import { extractExportGraph, findPageId } from './subgraph'
import { EXPORT_EVERY_TARGET, FIXED_SIZE_EXPORT, resolveExportNodes } from './targets'
import type {
  ExportRequest,
  ExportResult,
  FigWriteOptions,
  HTMLExportOptions,
  IOContext,
  IOFormatAdapter,
  RasterExportOptions,
  ReadDocumentInput,
  ReadDocumentResult,
  ReadWarning,
  SVGExportOptions
} from './types'

function lowerExt(name: string): string {
  const match = /\.([^.]+)$/.exec(name.toLowerCase())
  return match?.[1] ?? ''
}

function ensureSingleNode(target: ExportRequest['target']): string | null {
  if (target.scope === 'node') return target.nodeId
  if (target.scope === 'selection' && target.nodeIds.length === 1) return target.nodeIds[0]
  return null
}

async function renderRaster(
  request: ExportRequest,
  options: RasterExportOptions,
  context?: IOContext
): Promise<Uint8Array | null> {
  const target = resolveExportNodes(request)
  if (!target) return null
  const scale = options.scale ?? 1

  if (context?.canvasKit && context.renderer) {
    return renderNodesToImage(
      context.canvasKit,
      context.renderer,
      request.graph,
      target.pageId,
      target.nodeIds,
      {
        scale,
        format: options.format,
        quality: options.quality,
        trimTransparent: request.target.scope === 'page' || request.target.scope === 'document'
      }
    )
  }

  return headlessRenderNodes(request.graph, target.pageId, target.nodeIds, {
    scale,
    format: options.format,
    quality: options.quality,
    trimTransparent: request.target.scope === 'page' || request.target.scope === 'document'
  })
}

function rasterFormat<F extends RasterExportFormat>(format: F): IOFormatAdapter<Lowercase<F>> {
  const extension = format.toLowerCase() as Lowercase<F>
  let mimeType = 'image/png'
  if (format === 'JPG') mimeType = 'image/jpeg'
  else if (format === 'WEBP') mimeType = 'image/webp'

  return {
    id: extension,
    label: format,
    role: 'derived-export',
    category: 'raster',
    extensions: [extension],
    mimeTypes: [mimeType],
    support: {
      exportDocument: true,
      exportPage: true,
      exportSelection: true,
      exportNode: true
    },
    exportOptions: {
      scale: true,
      quality: format !== 'PNG',
      colorSpace: false
    },
    async exportContent(request, options?: RasterExportOptions, context?: IOContext) {
      const data = await renderRaster(
        request,
        {
          format,
          scale: options?.scale,
          quality: options?.quality
        },
        context
      )
      if (!data) throw new Error('Nothing to export')
      return {
        format: extension,
        mimeType,
        extension,
        data
      }
    }
  }
}

/** The file a document saves as: Figma's `.fig` for a design, FigJam's `.jam` for a board. */
export const DOCUMENT_EXTENSIONS: Readonly<Record<DocumentKind, 'fig' | 'jam'>> = {
  design: 'fig',
  board: 'jam'
}

export const figFormat: IOFormatAdapter<'fig'> = {
  id: 'fig',
  label: 'Lawha Document',
  role: 'native-document',
  category: 'document',
  extensions: ['fig', 'jam'],
  mimeTypes: ['application/octet-stream'],
  support: {
    readDocument: true,
    writeDocument: true,
    exportDocument: true,
    exportPage: true,
    exportSelection: true,
    exportNode: true
  },
  exportOptions: FIXED_SIZE_EXPORT,
  matchesFile(fileName) {
    const ext = lowerExt(fileName)
    return ext === 'fig' || ext === 'jam'
  },
  async readDocument(input) {
    const data = input.data.slice().buffer
    const graph = await parseFigFile(data, { populate: 'first-page' })
    return { graph, sourceFormat: 'fig' }
  },
  async writeDocument(graph, options?: FigWriteOptions, context?: IOContext) {
    return writeFig(graph, options, context, options?.thumbnailPageId)
  },
  async exportContent(request, options?: FigWriteOptions, context?: IOContext) {
    // A whole document is written as it is, so one opened from an archive keeps that archive.
    if (request.target.scope === 'document')
      return writeFig(request.graph, options, context, options?.thumbnailPageId, request.fileName)
    const extracted = extractExportGraph(request.graph, request.target)
    return writeFig(
      extracted.graph,
      options,
      context,
      options?.thumbnailPageId ?? extracted.pageId ?? undefined,
      request.fileName
    )
  }
}

/** A `.fig` named as asked, or else after the file it is written to, or else Untitled. */
async function writeFig(
  graph: SceneGraph,
  options: FigWriteOptions | undefined,
  context: IOContext | undefined,
  pageId: string | undefined,
  fileName?: string
): Promise<ExportResult> {
  const data = await exportFigFile(graph, {
    ck: context?.canvasKit,
    renderer: context?.renderer,
    pageId,
    renderHeadlessThumbnail: options?.renderThumbnail ?? false,
    documentName: options?.documentName ?? (fileName && filename(fileName))
  })
  const extension = DOCUMENT_EXTENSIONS[graph.documentKind]
  return { format: 'fig', mimeType: 'application/octet-stream', extension, data }
}

/** The size icons are fetched at; each is scaled to the box it is drawn in. */
const PEN_ICON_SIZE = 24

/**
 * An image's bytes: a data URL decoded by the platform's own URL handling, a file through the
 * host; null when either fails.
 */
async function loadPenImage(url: string, input: ReadDocumentInput): Promise<Uint8Array | null> {
  try {
    if (!isDataURL(url)) return (await input.readAsset?.(url)) ?? null
    // Through `URL`, which lowercases the scheme for runtimes that only fetch `data:`.
    return new Uint8Array(await (await fetch(new URL(url))).arrayBuffer())
  } catch {
    return null
  }
}

async function loadPenImages(
  urls: readonly string[],
  input: ReadDocumentInput
): Promise<Map<string, Uint8Array>> {
  const images = new Map<string, Uint8Array>()
  await Promise.all(
    urls.map(async (url) => {
      const bytes = await loadPenImage(url, input)
      if (bytes) images.set(url, bytes)
    })
  )
  return images
}

/** Icons from `provider`; a document whose icons cannot be fetched opens with empty icons. */
/** A request's options as a key, so requests drawn the same way share a fetch. */
const optionsKey = (options: Record<string, number> | undefined) => JSON.stringify(options ?? null)

/**
 * Icons from `provider`, fetched once for each way they are drawn; a document whose icons cannot
 * be fetched opens with empty icons.
 */
async function loadPenIcons(
  requests: readonly PenIconRequest[],
  provider: IconProvider
): Promise<PenIconSource> {
  const glyphs = new Map<string, IconData>()
  const byOptions = groupBy(requests, (request) => optionsKey(request.options))
  await Promise.all(
    Object.values(byOptions).map(async (group) => {
      const names = group.map((request) => request.name)
      const found = await provider
        .icons(names, PEN_ICON_SIZE, group[0]?.options)
        .catch(() => new Map<string, IconData>())
      for (const [name, icon] of found)
        glyphs.set(`${name}\0${optionsKey(group[0]?.options)}`, icon)
    })
  )
  return {
    draw(graph, frameId, name, size, color, options) {
      const icon = glyphs.get(`${name}\0${optionsKey(options)}`)
      if (!icon) return false
      drawIcon(graph, frameId, icon, size, color)
      return true
    }
  }
}

function isPenWriteRequest(options: unknown): options is { pageId?: string } {
  return typeof options === 'object' && options !== null && 'pageId' in options
}

/** A `.pen` document of one page, its images as data URLs, as pen.dev keeps them inline. */
function writePen(graph: SceneGraph, pageId?: string): ExportResult {
  const { json, losses } = writePenDocument(graph, {
    pageId,
    imageURL: (_hash, bytes) => `data:${imageMimeType(bytes)};base64,${fromUint8Array(bytes)}`
  })
  return {
    format: 'pen',
    mimeType: 'application/json',
    extension: 'pen',
    data: json,
    encoding: 'utf8',
    warnings: losses.map((loss) => ({
      code: `pen-${loss.code}`,
      subject: String(loss.count),
      message: `The .pen file leaves out ${loss.count} ${loss.code}`
    }))
  }
}

export const penFormat: IOFormatAdapter<'pen'> = {
  id: 'pen',
  label: 'Pencil Document',
  role: 'interchange-document',
  category: 'document',
  extensions: ['pen'],
  mimeTypes: ['application/json', 'text/plain'],
  support: {
    readDocument: true,
    writeDocument: true,
    exportDocument: true
  },
  laysOutOnRead: true,
  matchesFile(fileName, mimeType) {
    return lowerExt(fileName) === 'pen' || mimeType === 'application/json'
  },
  async writeDocument(graph, options) {
    return writePen(graph, isPenWriteRequest(options) ? options.pageId : undefined)
  },
  async exportContent(request) {
    if (request.target.scope !== 'document' && request.target.scope !== 'page')
      throw new Error('A .pen document holds whole pages')
    return writePen(
      request.graph,
      request.target.scope === 'page' ? request.target.pageId : undefined
    )
  },
  async readDocument(input, context) {
    const doc = parsePenDocument(new TextDecoder().decode(input.data))
    const assets = penAssets(doc)
    const [images, icons] = await Promise.all([
      loadPenImages(assets.images, input),
      loadPenIcons(assets.icons, context?.icons ?? defaultIcons)
    ])
    // A .pen file stores its layout intent, not the sizes and positions it implies.
    const graph = buildPenGraph(doc, {
      images,
      icons,
      layout: (target) =>
        layoutAuthoredNodes(
          target,
          target.getPages().map((page) => page.id)
        )
    })
    return { graph, sourceFormat: 'pen' }
  }
}

export const drawioFormat: IOFormatAdapter<'drawio'> = {
  id: 'drawio',
  label: 'draw.io Diagram',
  role: 'interchange-document',
  category: 'document',
  extensions: ['drawio', 'dio'],
  mimeTypes: ['application/vnd.jgraph.mxfile'],
  support: {
    readDocument: true,
    writeDocument: true,
    exportDocument: true,
    exportPage: true,
    exportSelection: true,
    exportNode: true
  },
  exportOptions: FIXED_SIZE_EXPORT,
  laysOutOnRead: true,
  // A draw.io PNG or SVG export opens as its diagram when its name says it is one.
  matchesFile(fileName, mimeType) {
    const ext = lowerExt(fileName)
    return (
      ext === 'drawio' ||
      ext === 'dio' ||
      isDrawIOExportFileName(fileName) ||
      mimeType === 'application/vnd.jgraph.mxfile'
    )
  },
  async readDocument(input) {
    const { readDrawIOBytes } = await import('@lawha/drawio')
    const { drawioToSceneGraph } = await import('./formats/drawio')
    const file = readDrawIOBytes(input.data)
    if (!file) throw new Error('This file holds no draw.io diagram')
    if (file.unreadable.length > 0) {
      throw new Error(`Could not read the draw.io pages ${file.unreadable.join(', ')}`)
    }
    const graph = drawioToSceneGraph(file)
    // draw.io stores label text, not the sizes it lays out to.
    layoutAuthoredNodes(
      graph,
      graph.getPages().map((page) => page.id)
    )
    return { graph, sourceFormat: 'drawio' }
  },
  async writeDocument(graph) {
    const pageIds = graph.getPages().map((page) => page.id)
    return writeDrawIO(graph, { pageIds })
  },
  // A page or a selection goes as a one-page diagram; the document, every page.
  async exportContent(request) {
    if (request.target.scope === 'document') {
      const pageIds = request.graph.getPages().map((page) => page.id)
      return writeDrawIO(request.graph, { pageIds })
    }
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    return writeDrawIO(request.graph, target)
  }
}

export const mermaidFormat: IOFormatAdapter<'mermaid'> = {
  id: 'mermaid',
  label: 'Mermaid Diagram',
  role: 'interchange-document',
  category: 'document',
  extensions: ['mmd', 'mermaid'],
  mimeTypes: ['text/vnd.mermaid'],
  support: {
    readDocument: true
  },
  laysOutOnRead: true,
  matchesFile(fileName, mimeType) {
    const ext = lowerExt(fileName)
    return ext === 'mmd' || ext === 'mermaid' || mimeType === 'text/vnd.mermaid'
  },
  async readDocument(input) {
    const { detectMermaidDiagram } = await import('@lawha/mermaid')
    const text = new TextDecoder().decode(input.data)
    if (!detectMermaidDiagram(text)) throw new Error('This file holds no Mermaid flowchart')
    // Mermaid stores a diagram's structure, which reading lays out with its text measured.
    const { mermaidToSceneGraph } = await import('./formats/mermaid')
    return { graph: await mermaidToSceneGraph(text), sourceFormat: 'mermaid' }
  }
}

/** Pages or layers as a draw.io file, loading the writer only when one is saved. */
async function writeDrawIO(graph: SceneGraph, target: DrawIOExportTarget): Promise<ExportResult> {
  const { writeDrawIOFile } = await import('@lawha/drawio')
  const { sceneGraphToDrawIO } = await import('./formats/drawio')
  return {
    format: 'drawio',
    mimeType: 'application/vnd.jgraph.mxfile',
    extension: 'drawio',
    data: writeDrawIOFile(sceneGraphToDrawIO(graph, target)),
    encoding: 'utf8'
  }
}

export const pngFormat = rasterFormat('PNG')
export const jpgFormat = rasterFormat('JPG')
export const webpFormat = rasterFormat('WEBP')

export const svgFormat: IOFormatAdapter<'svg'> = {
  id: 'svg',
  label: 'SVG',
  role: 'derived-export',
  category: 'vector',
  extensions: ['svg'],
  mimeTypes: ['image/svg+xml'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: { ...FIXED_SIZE_EXPORT, colorSpace: true },
  async exportContent(request, options?: SVGExportOptions) {
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const { renderNodesToLaidOutSVG } = await import('./formats/svg/text/layout')
    const data = await renderNodesToLaidOutSVG(
      request.graph,
      target.pageId,
      target.nodeIds,
      options
    )
    if (!data) throw new Error('Nothing to export')
    return {
      format: 'svg',
      mimeType: 'image/svg+xml',
      extension: 'svg',
      data,
      encoding: 'utf8'
    }
  }
}

/** A PDF, or the PDF inside an Illustrator file, as layers, saying when pages were left out. */
async function readPDFLayers(
  input: ReadDocumentInput,
  context: IOContext | undefined,
  sourceFormat: 'pdf' | 'ai'
): Promise<ReadDocumentResult> {
  const { readPDFDocument } = await import('./formats/pdf/import')
  const warnings: ReadWarning[] = []
  const graph = await readPDFDocument(input.data, {
    canvasKit: context?.canvasKit,
    name: input.name?.replace(sourceFormat === 'ai' ? /\.ai$/i : /\.pdf$/i, ''),
    onPageLimit: (read, total) =>
      warnings.push({
        code: 'pdf-page-limit',
        subject: `${read}/${total}`,
        message: `Opened the first ${read} of ${total} pages. Split the PDF to open the rest.`
      })
  })
  return { graph, sourceFormat, ...(warnings.length > 0 ? { warnings } : {}) }
}

export const pdfFormat: IOFormatAdapter<'pdf'> = {
  id: 'pdf',
  label: 'PDF',
  role: 'derived-export',
  category: 'vector',
  extensions: ['pdf'],
  mimeTypes: ['application/pdf'],
  support: { ...EXPORT_EVERY_TARGET, readDocument: true },
  exportOptions: FIXED_SIZE_EXPORT,
  // Text layers are sized to their text as they are read.
  laysOutOnRead: true,
  async readDocument(input, context) {
    return readPDFLayers(input, context, 'pdf')
  },
  async exportContent(request, _options?: unknown, context?: IOContext) {
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    // Embedded, as Figma embeds every face its PDFs draw.
    const { exportPDFDocument } = await import('./formats/pdf/document')
    // A publication's pages each print on a page of their own, in reading order.
    const specs = publicationPDFPages(request.graph, target.pageId, target.nodeIds) ?? [target]
    const data = (
      await exportPDFDocument(request.graph, specs, {
        embedFonts: true,
        steps: exportSteps(context)
      })
    )?.data
    if (!data) throw new Error('Nothing to export')
    return {
      format: 'pdf',
      mimeType: 'application/pdf',
      extension: 'pdf',
      data
    }
  }
}

/**
 * A press-ready PDF: each top-level layer a page with bleed and crop marks, colours in CMYK and
 * die-line or named spot inks as Separations, trim and bleed boxes, and an output intent; it
 * declares PDF/X-1a (PDF/X-4 with a profile) when nothing in it rules that out.
 */
export const pdfPrintFormat: IOFormatAdapter<'pdf-print'> = {
  id: 'pdf-print',
  label: 'PDF for print (CMYK, PDF/X)',
  role: 'derived-export',
  category: 'print',
  extensions: ['pdf'],
  mimeTypes: ['application/pdf'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: FIXED_SIZE_EXPORT,
  async exportContent(request, options?: PDFPrintOptions, context?: IOContext) {
    const target = resolvePPTXExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const specs =
      publicationPDFPages(request.graph, target.pageId, target.nodeIds) ??
      target.nodeIds.map((nodeId) => ({
        pageId: findPageId(request.graph, nodeId) ?? target.pageId,
        nodeIds: [nodeId],
        label: request.graph.getNode(nodeId)?.name
      }))
    const { exportPrintPDF } = await import('./formats/pdf/print')
    const result = await exportPrintPDF(request.graph, specs, {
      canvasKit: context?.canvasKit,
      title: request.fileName ? filename(request.fileName) : undefined,
      steps: exportSteps(context),
      ...options
    })
    if (!result) throw new Error('Nothing to export')
    const warnings = [
      ...result.issues.map((issue) => ({ ...issue, blocking: true })),
      ...result.notes
    ]
    return {
      format: 'pdf-print',
      mimeType: 'application/pdf',
      extension: 'pdf',
      data: result.data,
      ...(warnings.length > 0 ? { warnings } : {})
    }
  }
}

/**
 * Every top-level frame becomes a slide, so a PPTX document export spans all
 * pages — the shared resolver only reaches the first one.
 */
function resolvePPTXExportNodes(
  request: ExportRequest
): { pageId: string; nodeIds: string[] } | null {
  if (request.target.scope !== 'document') return resolveExportNodes(request)
  const pages = request.graph.getPages()
  if (!pages.length) return null
  return { pageId: pages[0].id, nodeIds: pages.flatMap((page) => page.childIds) }
}

export const pptxFormat: IOFormatAdapter<'pptx'> = {
  id: 'pptx',
  label: 'PowerPoint',
  role: 'derived-export',
  category: 'print',
  extensions: ['pptx'],
  mimeTypes: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  support: { ...EXPORT_EVERY_TARGET, readDocument: true },
  exportOptions: FIXED_SIZE_EXPORT,
  async readDocument(input) {
    const { readPPTXDocument } = await import('./formats/pptx/import')
    return { graph: await readPPTXDocument(input.data), sourceFormat: 'pptx' }
  },
  async exportContent(request, options?: PPTXExportOptions, context?: IOContext) {
    const target = resolvePPTXExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const { renderNodesToPPTX } = await import('./formats/pptx')
    const data = await renderNodesToPPTX(request.graph, target.pageId, target.nodeIds, {
      ...options,
      context: options?.context ?? context
    })
    if (!data) throw new Error('Nothing to export')
    return {
      format: 'pptx',
      mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      extension: 'pptx',
      data
    }
  }
}

export const jsxFormat: IOFormatAdapter<'jsx'> = {
  id: 'jsx',
  label: 'JSX',
  role: 'derived-export',
  category: 'code',
  extensions: ['jsx'],
  mimeTypes: ['text/plain', 'text/jsx'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: FIXED_SIZE_EXPORT,
  async exportContent(request): Promise<ExportResult> {
    const nodeId = ensureSingleNode(request.target)
    // A page or document exports its top-level layers, as Tailwind JSX does.
    const nodeIds = nodeId ? [nodeId] : (resolveExportNodes(request)?.nodeIds ?? [])
    const data = selectionToJSX(nodeIds, request.graph)
    if (!data) throw new Error('Nothing to export')
    return {
      format: 'jsx',
      mimeType: 'text/plain',
      extension: 'jsx',
      data,
      encoding: 'utf8'
    }
  }
}

export const htmlFormat: IOFormatAdapter<'html'> = {
  id: 'html',
  label: 'HTML',
  role: 'derived-export',
  category: 'code',
  extensions: ['html'],
  mimeTypes: ['text/html'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: FIXED_SIZE_EXPORT,
  async exportContent(request, options?: HTMLExportOptions) {
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const { renderNodesToHTML } = await import('./formats/html')
    const { html, assets } = await renderNodesToHTML(
      request.graph,
      target.nodeIds,
      options,
      request.fileName
    )
    return {
      format: 'html',
      mimeType: 'text/html',
      extension: 'html',
      data: html,
      encoding: 'utf8',
      assets
    }
  }
}

export const tailwindJSXFormat: IOFormatAdapter<'tailwind-jsx'> = {
  id: 'tailwind-jsx',
  label: 'Tailwind JSX',
  role: 'derived-export',
  category: 'code',
  extensions: ['jsx'],
  mimeTypes: ['text/plain', 'text/jsx'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: FIXED_SIZE_EXPORT,
  async exportContent(request) {
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const { sceneNodesToTailwindJSX } = await import('@lawha/dom-css/export')
    const { vectorElement } = await import('#core/io/formats/html/vectors')
    const data = sceneNodesToTailwindJSX(request.graph, target.nodeIds, { vectorElement })
    if (!data) throw new Error('Nothing to export')
    return {
      format: 'tailwind-jsx',
      mimeType: 'text/plain',
      extension: 'jsx',
      data,
      encoding: 'utf8'
    }
  }
}

/**
 * Illustrator documents. Since Illustrator 9 an `.ai` file is a PDF with Illustrator's private
 * data alongside, which every PDF reader draws, so it opens through the PDF reader. Files saved
 * without "Create PDF Compatible File" hold no PDF and are refused with that advice.
 */
export const aiFormat: IOFormatAdapter<'ai'> = {
  id: 'ai',
  label: 'Illustrator',
  role: 'interchange-document',
  category: 'document',
  extensions: ['ai'],
  mimeTypes: ['application/illustrator', 'application/postscript'],
  support: { readDocument: true },
  laysOutOnRead: true,
  matchesFile(fileName) {
    return lowerExt(fileName) === 'ai'
  },
  async readDocument(input, context) {
    const head = new TextDecoder().decode(input.data.subarray(0, 8))
    if (!head.startsWith('%PDF')) {
      throw new Error(
        'This Illustrator file has no PDF inside. In Illustrator, save it again with “Create PDF Compatible File” on.'
      )
    }
    return readPDFLayers(input, context, 'ai')
  }
}

/** Photoshop and Affinity documents: layers in, layers out. */
export const psdFormat: IOFormatAdapter<'psd'> = {
  id: 'psd',
  label: 'Photoshop',
  role: 'interchange-document',
  category: 'document',
  extensions: ['psd', 'psb'],
  mimeTypes: ['image/vnd.adobe.photoshop', 'application/x-photoshop'],
  support: { readDocument: true, exportSelection: true, exportNode: true },
  exportOptions: FIXED_SIZE_EXPORT,
  matchesFile(fileName, mimeType) {
    const ext = lowerExt(fileName)
    return ext === 'psd' || ext === 'psb' || mimeType === 'image/vnd.adobe.photoshop'
  },
  async readDocument(input, context) {
    const { readPSDDocument } = await import('./formats/psd')
    const graph = await readPSDDocument(input.data, {
      canvasKit: context?.canvasKit,
      name: input.name?.replace(/\.ps[db]$/i, '')
    })
    return { graph, sourceFormat: 'psd' }
  },
  async exportContent(request, _options?: unknown, context?: IOContext) {
    const rootId = ensureSingleNode(request.target)
    if (!rootId) throw new Error('Select one frame to export as Photoshop')
    const { writePSDDocument } = await import('./formats/psd')
    // The writer renders each layer at full opacity in turn, so it works on a copy: the document
    // itself must not change, nor count as edited, because it was exported.
    const { graph } = extractExportGraph(request.graph, { scope: 'selection', nodeIds: [rootId] })
    const data = await writePSDDocument({
      graph,
      rootId,
      canvasKit: context?.canvasKit,
      rasterize: (nodeIds) =>
        renderRaster(
          { graph, target: { scope: 'selection', nodeIds } },
          { format: 'PNG', scale: 1 },
          context
        )
    })
    return { format: 'psd', mimeType: 'image/vnd.adobe.photoshop', extension: 'psd', data }
  }
}

/** The pauses, cancellation and progress a host gives a long export. */
function exportSteps(context: IOContext | undefined) {
  return { pause: context?.pause, signal: context?.signal, progress: context?.progress }
}

/** Everything a coding agent needs to rebuild the selection exactly; see `formats/handoff`. */
export const handoffFormat: IOFormatAdapter<'handoff'> = {
  id: 'handoff',
  label: 'Code handoff (Claude Code)',
  role: 'derived-export',
  category: 'code',
  extensions: ['zip'],
  mimeTypes: ['application/zip'],
  support: EXPORT_EVERY_TARGET,
  exportOptions: FIXED_SIZE_EXPORT,
  async exportContent(request, _options?: unknown, context?: IOContext) {
    const target = resolveExportNodes(request)
    if (!target) throw new Error('Nothing to export')
    const [{ exportHandoffPackage }, { sceneNodesToTailwindJSX }, { vectorElement }] =
      await Promise.all([
        import('./formats/handoff'),
        import('@lawha/dom-css/export'),
        import('#core/io/formats/html/vectors')
      ])
    const data = await exportHandoffPackage({
      graph: request.graph,
      nodeIds: target.nodeIds,
      tailwindJSX: sceneNodesToTailwindJSX(request.graph, target.nodeIds, { vectorElement }),
      canvasKit: context?.canvasKit,
      pause: context?.pause,
      signal: context?.signal,
      progress: context?.progress,
      rasterize: (nodeIds, scale) =>
        renderRaster(
          { ...request, target: { scope: 'selection', nodeIds } },
          { format: 'PNG', scale },
          context
        )
    })
    return { format: 'handoff', mimeType: 'application/zip', extension: 'zip', data }
  }
}

export { storiesCSVFormat, storiesMarkdownFormat } from './formats/stories'

export const BUILTIN_IO_FORMATS = [
  figFormat,
  penFormat,
  drawioFormat,
  mermaidFormat,
  pngFormat,
  jpgFormat,
  webpFormat,
  svgFormat,
  pdfFormat,
  pdfPrintFormat,
  pptxFormat,
  jsxFormat,
  tailwindJSXFormat,
  htmlFormat,
  handoffFormat,
  storiesMarkdownFormat,
  storiesCSVFormat,
  psdFormat,
  aiFormat
] as const satisfies readonly IOFormatAdapter[]

export type BuiltinIOFormatId = (typeof BUILTIN_IO_FORMATS)[number]['id']
