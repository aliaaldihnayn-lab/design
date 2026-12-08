import type { Editor } from '@lawha/core'
import type { ExportRequest, ExportWarning, IOContext, IORegistry } from '@lawha/core/io'

import { getExportBytes } from '@/app/document/export/files'

import type { SaveFormat } from './formats'

export interface RenderedFile {
  bytes: Uint8Array
  mimeType: string
  warnings: ExportWarning[]
}

function context(editor: Editor): IOContext | undefined {
  return editor.renderer ? { canvasKit: editor.renderer.ck, renderer: editor.renderer } : undefined
}

/** The layer a one-canvas format such as Photoshop saves: the page's only layer, or its first frame. */
function frameTarget(editor: Editor, pageId: string): ExportRequest['target'] {
  const layers = editor.graph.getChildren(pageId)
  const frame = layers.length === 1 ? layers[0] : layers.find((layer) => layer.type === 'FRAME')
  const layer = frame ?? layers.at(0)
  if (!layer) throw new Error('The page has nothing to save')
  return { scope: 'node', nodeId: layer.id }
}

/**
 * The document as a file in `format`. `.fig` comes from `buildFigFile`, which knows the document's
 * name and thumbnail; every other format from the IO adapter that writes it, given the whole
 * document, the page in front, or one frame, as the format holds.
 */
export async function renderDocumentFile(
  editor: Editor,
  io: IORegistry,
  format: SaveFormat,
  buildFigFile: () => Uint8Array | Promise<Uint8Array>
): Promise<RenderedFile> {
  if (format.id === 'fig') {
    return { bytes: await buildFigFile(), mimeType: 'application/octet-stream', warnings: [] }
  }
  const pageId = editor.state.currentPageId
  const adapter = io.getFormat(format.io)
  if (!adapter) throw new Error(`Lawha cannot write ${format.label}`)
  if (adapter.writeDocument && format.content === 'document') {
    const result = await io.writeDocument(format.io, editor.graph, undefined, context(editor))
    return {
      bytes: getExportBytes(result.data),
      mimeType: format.mimeType,
      warnings: result.warnings ?? []
    }
  }
  let target: ExportRequest['target']
  if (format.content === 'frame') target = frameTarget(editor, pageId)
  else if (format.content === 'document' && adapter.support.exportDocument)
    target = { scope: 'document' }
  else target = { scope: 'page', pageId }
  const result = await io.exportContent(
    format.io,
    { graph: editor.graph, target },
    undefined,
    context(editor)
  )
  return {
    bytes: getExportBytes(result.data),
    mimeType: format.mimeType,
    warnings: result.warnings ?? []
  }
}
