import { BUILTIN_IO_FORMATS, DOCUMENT_EXTENSIONS, type BuiltinIOFormatId } from '@lawha/core/io'
import type { DocumentKind } from '@lawha/scene-graph'
import { EXPORT_FORMAT_IDS } from '@lawha/scene-graph/export-format'

/**
 * What saving in a format loses, each a sentence the Save As dialog and the in-place save warning
 * show in the person's language.
 */
export const SAVE_LOSSES = [
  'onePage',
  'oneFrame',
  'flatDrawing',
  'pixels',
  'pixelLayers',
  'code',
  'prototypes',
  'instances',
  'variables',
  'effects',
  'slides',
  'pdfPages',
  'illustrator',
  'cmyk'
] as const
export type SaveLoss = (typeof SAVE_LOSSES)[number]

/** What a saved file holds of the document. */
export type SaveContent =
  /** Every page, as the format writes a whole document. */
  | 'document'
  /** The page in front. */
  | 'page'
  /** One frame of the page in front, as a Photoshop document has one canvas. */
  | 'frame'

export interface SaveFormat {
  /** The format's id, which a document remembers as the one it saves in. */
  id: string
  /** The IO adapter that writes it. */
  io: BuiltinIOFormatId
  /** Its name, as the format calls itself. */
  label: string
  extension: string
  mimeType: string
  /**
   * Whether the file opens again as this document, so saving in it makes it where Save writes
   * from then on. Other formats save a copy and the document keeps saving where it did.
   */
  editable: boolean
  content: SaveContent
  losses: readonly SaveLoss[]
}

interface SaveFormatSpec {
  io: BuiltinIOFormatId
  /** A product name, where the format is known by one rather than by its adapter's label. */
  label?: string
  extension?: string
  editable?: boolean
  content: SaveContent
  losses: readonly SaveLoss[]
}

const DRAWING: readonly SaveLoss[] = ['flatDrawing', 'prototypes']

/**
 * Every format Lawha writes a document in: its own `.fig`, the documents other apps edit, and
 * each format of the export registry (`EXPORT_FORMAT_IDS`) with the code exports beside them.
 */
const SPECS: Readonly<Partial<Record<string, SaveFormatSpec>>> = {
  fig: { io: 'fig', editable: true, content: 'document', losses: [] },
  pen: {
    io: 'pen',
    label: 'Pencil (.pen)',
    editable: true,
    content: 'page',
    losses: ['onePage', 'instances', 'variables', 'prototypes']
  },
  drawio: {
    io: 'drawio',
    label: 'draw.io',
    editable: true,
    content: 'document',
    losses: ['instances', 'variables', 'effects', 'prototypes']
  },
  pdf: { io: 'pdf', content: 'document', losses: ['pdfPages', ...DRAWING] },
  'pdf-print': {
    io: 'pdf-print',
    label: 'PDF/X',
    content: 'document',
    losses: ['pdfPages', 'cmyk', ...DRAWING]
  },
  ai: {
    io: 'pdf',
    label: 'Illustrator',
    extension: 'ai',
    content: 'document',
    losses: ['illustrator', 'pdfPages', ...DRAWING]
  },
  svg: { io: 'svg', content: 'page', losses: ['onePage', ...DRAWING] },
  png: { io: 'png', content: 'page', losses: ['onePage', 'pixels'] },
  jpg: { io: 'jpg', content: 'page', losses: ['onePage', 'pixels'] },
  webp: { io: 'webp', content: 'page', losses: ['onePage', 'pixels'] },
  psd: {
    io: 'psd',
    label: 'Photoshop',
    content: 'frame',
    losses: ['oneFrame', 'pixelLayers', 'prototypes']
  },
  pptx: {
    io: 'pptx',
    label: 'PowerPoint',
    content: 'document',
    losses: ['slides', 'effects', 'prototypes']
  },
  html: { io: 'html', content: 'page', losses: ['onePage', 'code'] },
  jsx: { io: 'jsx', content: 'page', losses: ['onePage', 'code'] },
  'tailwind-jsx': {
    io: 'tailwind-jsx',
    label: 'Tailwind JSX',
    content: 'page',
    losses: ['onePage', 'code']
  },
  handoff: {
    io: 'handoff',
    label: 'Claude Code (.zip)',
    content: 'page',
    losses: ['onePage', 'code']
  }
}

/** The order the Save As dialog lists formats in: documents first, then the exports. */
const ORDER = [
  'fig',
  'pen',
  'drawio',
  ...EXPORT_FORMAT_IDS.filter((id) => id !== 'drawio' && id !== 'handoff'),
  'ai',
  'html',
  'jsx',
  'tailwind-jsx',
  'handoff'
] as const

function formatOf(id: string, kind: DocumentKind): SaveFormat | null {
  const spec = SPECS[id]
  const adapter = spec ? BUILTIN_IO_FORMATS.find((format) => format.id === spec.io) : undefined
  if (!spec || !adapter) return null
  const writes =
    adapter.support.writeDocument ||
    adapter.support.exportDocument ||
    adapter.support.exportPage ||
    adapter.support.exportSelection
  if (!writes) return null
  const extension =
    id === 'fig' ? DOCUMENT_EXTENSIONS[kind] : (spec.extension ?? adapter.extensions[0])
  return {
    id,
    io: spec.io,
    label: spec.label ?? (id === 'fig' ? 'Lawha / Figma (.fig)' : adapter.label),
    extension,
    mimeType:
      id === 'ai' ? 'application/postscript' : (adapter.mimeTypes[0] ?? 'application/octet-stream'),
    editable: spec.editable ?? false,
    content: spec.content,
    losses: spec.losses
  }
}

/** The formats a document of `kind` can be saved in, in the order the Save As dialog lists them. */
export function listSaveFormats(kind: DocumentKind = 'design'): SaveFormat[] {
  return ORDER.flatMap((id) => formatOf(id, kind) ?? [])
}

export function getSaveFormat(id: string, kind: DocumentKind = 'design'): SaveFormat | null {
  return formatOf(id, kind)
}

/**
 * The format Save writes a document opened from a file in: the one it was read from, when Lawha
 * writes it. Null for a format Lawha only reads, such as Mermaid, or only exports, such as HTML;
 * Save As then asks for one.
 */
export function saveFormatForSource(
  sourceFormat: string,
  kind: DocumentKind = 'design'
): SaveFormat | null {
  const format = formatOf(sourceFormat, kind)
  // Lawha's HTML is an export, not the page someone wrote, so it never replaces it.
  return format?.losses.includes('code') ? null : format
}

/** Whether saving in place loses something, so the person is asked once before it does. */
export function losesContent(format: SaveFormat): boolean {
  return format.losses.length > 0
}

/** `name` with the format's extension in place of any extension Lawha writes. */
export function fileNameFor(name: string, format: SaveFormat): string {
  const known = new Set(listSaveFormats().flatMap((entry) => [entry.extension, 'jam']))
  const dot = name.lastIndexOf('.')
  const base = dot > 0 && known.has(name.slice(dot + 1).toLowerCase()) ? name.slice(0, dot) : name
  return `${base.trim() || 'Untitled'}.${format.extension}`
}
