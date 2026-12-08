import { uniqBy } from 'es-toolkit'

import type { Editor, EditorState } from '@lawha/core'
import type {
  BuiltinIOFormatId,
  ExportRequest,
  ExportWarning,
  IOContext,
  IORegistry
} from '@lawha/core/io'
import { yieldToEventLoop } from '@lawha/core/tasks'
import { tasksMessages } from '@lawha/vue/i18n'

import {
  bundleExportFiles,
  createExportTargetActions,
  getExportBaseName,
  getExportBytes,
  getExportFileName,
  getExportOptions,
  saveExportedFile,
  type ExportedFile
} from '@/app/document/export/files'
import type { ExportOptions } from '@/app/document/export/types'
import { tasks } from '@/app/tasks'
import { trackDocumentFormat } from '@/app/telemetry'

type DownloadBlob = (data: Uint8Array, filename: string, mime: string) => void

export interface ExportTargetRequest {
  target: ExportRequest['target']
  formatId: string
  options?: ExportOptions
}

export function createDocumentExportActions(
  editor: Editor,
  state: EditorState,
  io: IORegistry,
  downloadBlob: DownloadBlob
) {
  const { renderExportImage, getSelectionExportTarget, listSelectionExportFormats } =
    createExportTargetActions(editor, state, io)

  async function renderExportFile(
    target: ExportRequest['target'],
    formatId: string,
    options?: ExportOptions,
    task?: Pick<IOContext, 'signal' | 'progress'>
  ): Promise<ExportedFile> {
    const format = io.getFormat(formatId)
    if (!format) throw new Error(`Unknown export format: ${formatId}`)

    const exportOptions = getExportOptions(format, options)

    const context: IOContext = { pause: yieldToEventLoop, ...task }
    if (editor.renderer) {
      context.canvasKit = editor.renderer.ck
      context.renderer = editor.renderer
    }
    const result = await io.exportContent(
      formatId,
      { graph: editor.graph, target },
      exportOptions,
      context
    )

    const baseName = getExportBaseName(editor.graph, target)
    return {
      bytes: getExportBytes(result.data),
      fileName: getExportFileName(baseName, format, result.extension, options),
      format: format.label,
      ext: `.${result.extension}`,
      mime: result.mimeType,
      ...(result.warnings ? { warnings: result.warnings } : {})
    }
  }

  function saveExportFile(file: ExportedFile): Promise<boolean> {
    return saveExportedFile(
      file.bytes,
      file.fileName,
      file.format,
      file.ext,
      file.mime,
      downloadBlob
    )
  }

  /**
   * Renders the files as a task: its progress counts the files, the canvas and input get a turn
   * between them, and cancelling stops before the next one. `undefined` once cancelled.
   */
  function renderAsTask(
    requests: ExportTargetRequest[],
    name: string
  ): Promise<ExportedFile[] | undefined> {
    return tasks.run({ title: tasksMessages.get().exportFile({ name }) }, async (task) => {
      const files: ExportedFile[] = []
      for (const [index, request] of requests.entries()) {
        task.signal.throwIfAborted()
        task.report({ step: 'writing', fraction: index / requests.length })
        files.push(
          await renderExportFile(request.target, request.formatId, request.options, {
            signal: task.signal,
            progress: (fraction) => task.report({ fraction: (index + fraction) / requests.length })
          })
        )
        await yieldToEventLoop()
      }
      return files
    })
  }

  async function exportTarget(
    target: ExportRequest['target'],
    formatId: string,
    options?: ExportOptions
  ) {
    const name = getExportBaseName(editor.graph, target)
    const files = await renderAsTask([{ target, formatId, options }], name)
    if (files?.[0] && (await saveExportFile(files[0]))) {
      trackDocumentFormat('document_exported', formatId)
    }
  }

  // Export a batch of targets. A single file downloads directly; multiple files
  // are bundled into one zip so the user gets a single download. Returns the warnings the
  // files gave, each once.
  async function exportTargets(requests: ExportTargetRequest[]): Promise<ExportWarning[]> {
    if (requests.length === 0) return []

    const baseNames = new Set(requests.map((r) => getExportBaseName(editor.graph, r.target)))
    const zipBaseName = baseNames.size === 1 ? [...baseNames][0] : 'export'
    const files = await renderAsTask(requests, zipBaseName)
    if (!files) return []

    const saved =
      files.length === 1
        ? await saveExportFile(files[0])
        : await saveExportedFile(
            bundleExportFiles(files),
            `${zipBaseName}.zip`,
            'ZIP',
            '.zip',
            'application/zip',
            downloadBlob
          )
    // Counted once delivered, so a failed render or a cancelled save is not an export.
    if (saved)
      for (const { formatId } of requests) trackDocumentFormat('document_exported', formatId)
    return uniqBy(
      files.flatMap((file) => file.warnings ?? []),
      (warning) => `${warning.code}:${warning.subject ?? ''}`
    )
  }

  async function exportSelection(scale: number, formatId: BuiltinIOFormatId) {
    await exportTarget(getSelectionExportTarget(), formatId, { scale })
  }

  return {
    renderExportImage,
    listSelectionExportFormats,
    exportTarget,
    exportTargets,
    exportSelection
  }
}
