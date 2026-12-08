import { writeFile as tauriWrite } from '@tauri-apps/plugin-fs'
import { dirname, join } from 'pathe'
import { filename } from 'pathe/utils'

import type { EditorState } from '@lawha/core'
import { filesMessages } from '@lawha/vue/i18n'

import { downloadBlob } from '@/app/document/io/browser'
import { isFileWriteRefused, supportsFileSystemAccess } from '@/app/document/io/capability'
import { documentFileName } from '@/app/document/io/names'
import {
  chooseBrowserSaveHandle,
  chooseTauriSavePath,
  ensureWritePermission
} from '@/app/document/io/save/targets'
import type { DocumentSourceAccess } from '@/app/document/io/types'
import { createDocumentWriter } from '@/app/document/io/write'
import {
  fileNameFor,
  getSaveFormat,
  losesContent,
  type SaveFormat
} from '@/app/document/save-as/formats'
import { IS_TAURI } from '@/constants'

type SaveDocumentState = EditorState & { documentName: string }

/** What the person chose before a save in place that loses content. */
export type InPlaceChoice = 'save' | 'save-with-copy' | 'cancel'

/** Why Save asks where to save instead of writing. */
export type SaveAsReason = 'menu' | 'unwritable' | 'permission'

type SaveActionsOptions = Omit<DocumentSourceAccess, 'getSavedVersion'> & {
  state: SaveDocumentState
  /** The document's content revision, recorded as the saved version. */
  version: () => number
  /** The document as a file in `format`. */
  buildFile: (format: SaveFormat) => Uint8Array | Promise<Uint8Array>
  startWatchingFile: () => void
  stopWatchingFile: () => void
  onWriteSuccess?: (version: number) => void | Promise<void>
  onDownloadSuccess?: (version: number) => void | Promise<void>
  /** Asks before the first save in place that loses content; Save without a dialog saves. */
  confirmInPlace?: (format: SaveFormat, fileName: string) => Promise<InPlaceChoice>
  /** Asks where and in which format to save, as Save As does; false when nothing was saved. */
  chooseSaveAs?: (reason: SaveAsReason) => Promise<boolean>
  /** Whether the document came from a file in a format Lawha reads but does not write back. */
  isUnwritableSource?: () => boolean
}

/** A file's name from its path or handle, which the title shows for a file not in `.fig`. */
function targetName(format: SaveFormat, name: string): string {
  return format.id === 'fig' ? (filename(name) ?? name) : name
}

export function createSaveActions({
  state,
  version: currentVersion,
  buildFile,
  getFilePath,
  setFilePath,
  getFileHandle,
  setFileHandle,
  getDownloadName,
  setDownloadName,
  getStorageBinding,
  setStorageBinding,
  getSaveFormat: getFormatId,
  setSaveFormat,
  isInPlaceConfirmed,
  setInPlaceConfirmed,
  hasWritableSource,
  setSourceIdentity,
  setSavedVersion,
  setLastWriteTime,
  startWatchingFile,
  stopWatchingFile,
  onWriteSuccess,
  onDownloadSuccess,
  confirmInPlace,
  chooseSaveAs,
  isUnwritableSource = () => false
}: SaveActionsOptions) {
  const writeFile = createDocumentWriter({
    state,
    getFilePath,
    getFileHandle,
    getStorageBinding,
    getFormat: () => getFormatId(),
    setSavedVersion,
    setLastWriteTime,
    onWriteSuccess
  })

  const figFormat = () => {
    const format = getSaveFormat('fig', state.documentKind)
    if (!format) throw new Error('Lawha cannot write .fig files')
    return format
  }

  /** The format Save writes: the document's own, or `.fig` while it is kept in storage. */
  function currentFormat(): SaveFormat {
    if (getStorageBinding()) return figFormat()
    return getSaveFormat(getFormatId(), state.documentKind) ?? figFormat()
  }

  async function buildVersioned(format: SaveFormat) {
    const version = currentVersion()
    return { data: await buildFile(format), version }
  }

  /**
   * Writes a `.fig` copy beside the file the document saves to, so a save in a format that loses
   * content keeps everything too. Browsers cannot write beside a file, so they ask where.
   */
  async function keepFigCopy(): Promise<void> {
    const fig = figFormat()
    const data = await buildFile(fig)
    const path = getFilePath()
    if (IS_TAURI && path) {
      await tauriWrite(join(dirname(path), fileNameFor(filename(path) ?? 'Untitled', fig)), data)
      return
    }
    const name = fileNameFor(getFileHandle()?.name ?? getDownloadName() ?? state.documentName, fig)
    const handle = supportsFileSystemAccess() ? await chooseBrowserSaveHandle(fig, name) : null
    if (handle) {
      const writable = await handle.createWritable()
      await writable.write(new Uint8Array(data))
      await writable.close()
    } else if (!supportsFileSystemAccess()) {
      downloadBlob(new Uint8Array(data), name, 'application/octet-stream')
    }
  }

  /** Asks once per document before a save in place loses content; true to go on. */
  async function approveInPlace(
    format: SaveFormat,
    fileName: string,
    interactive: boolean
  ): Promise<boolean> {
    if (!interactive || !losesContent(format) || isInPlaceConfirmed()) return true
    const choice = confirmInPlace ? await confirmInPlace(format, fileName) : 'save'
    if (choice === 'cancel') return false
    setInPlaceConfirmed(true)
    if (choice === 'save-with-copy') await keepFigCopy()
    return true
  }

  /** Writes the document over the file or storage entry it saves to. */
  async function saveInPlace(format: SaveFormat, interactive: boolean): Promise<boolean> {
    const filePath = getFilePath()
    const fileHandle = getFileHandle()
    if (getStorageBinding()) {
      const { data, version } = await buildVersioned(format)
      return writeFile(data, version)
    }
    const name = fileHandle?.name ?? filePath?.split(/[\\/]/).pop() ?? ''
    if (!(await approveInPlace(format, name, interactive))) return false
    const denied = fileHandle && !IS_TAURI && !(await ensureWritePermission(fileHandle))
    if (denied) return chooseSaveAs && interactive ? chooseSaveAs('permission') : false
    const { data, version } = await buildVersioned(format)
    const wrote = await writeFile(data, version)
    if (wrote) setSourceIdentity({ handle: fileHandle, path: filePath })
    return wrote
  }

  /**
   * Save: to the file the document came from or was saved to, in its format; a new document asks
   * where to save its `.fig`. Automation saves with `interactive` off, which asks nothing.
   */
  async function saveFigFile({
    interactive = true
  }: { interactive?: boolean } = {}): Promise<boolean> {
    const downloadName = getDownloadName()
    const format = currentFormat()
    if (hasWritableSource()) return saveInPlace(format, interactive)
    if (downloadName) {
      if (!(await approveInPlace(format, downloadName, interactive))) return false
      const { data, version } = await buildVersioned(format)
      downloadBlob(new Uint8Array(data), downloadName, format.mimeType)
      await onDownloadSuccess?.(version)
      return true
    }
    // A file Lawha cannot write back to says so in Save As; a new document saves as `.fig`.
    if (chooseSaveAs && interactive && isUnwritableSource()) return chooseSaveAs('unwritable')
    return saveFigFileAs()
  }

  /** Makes `format` where Save writes from now on, at the file `path` or `handle` names. */
  function retarget(
    format: SaveFormat,
    target: { path: string | null; handle: FileSystemFileHandle | null },
    name: string
  ) {
    stopWatchingFile()
    setStorageBinding(null)
    setFilePath(target.path)
    setFileHandle(target.handle)
    setDownloadName(target.path || target.handle ? null : name)
    setSaveFormat(format.id)
    // The person chose this format just now, knowing what it keeps.
    setInPlaceConfirmed(true)
    state.documentName = targetName(format, name)
  }

  /**
   * Saves the document as `fileName` in `format`, asking where with the platform's dialog. A
   * format that opens again as this document becomes where Save writes; any other format saves
   * a copy and the document keeps saving where it did. False when cancelled.
   */
  async function saveAs(format: SaveFormat, fileName: string): Promise<boolean> {
    const name = fileNameFor(fileName, format)
    const { data, version } = await buildVersioned(format)

    if (IS_TAURI) {
      const path = await chooseTauriSavePath(format, name)
      if (!path) return false
      const savedName = path.split(/[\\/]/).pop() ?? name
      if (!format.editable) {
        await tauriWrite(path, data)
        return true
      }
      retarget(format, { path, handle: null }, savedName)
      const wrote = await writeFile(data, version)
      if (wrote) setSourceIdentity({ handle: null, path })
      if (format.id === 'fig') startWatchingFile()
      return wrote
    }

    const handle = supportsFileSystemAccess() ? await chooseBrowserSaveHandle(format, name) : null
    if (handle) {
      if (!format.editable) {
        try {
          const writable = await handle.createWritable()
          await writable.write(new Uint8Array(data))
          await writable.close()
        } catch (error) {
          if (!isFileWriteRefused(error)) throw error
          downloadBlob(new Uint8Array(data), handle.name, format.mimeType)
        }
        return true
      }
      retarget(format, { path: null, handle }, handle.name)
      try {
        const wrote = await writeFile(data, version)
        if (wrote) setSourceIdentity({ handle, path: null })
        if (format.id === 'fig') startWatchingFile()
        return wrote
      } catch (error) {
        if (!isFileWriteRefused(error)) throw error
        // The browser gave out the file but will not write to it: download it under that name,
        // and forget the file, so the tab is not taken for it.
        setFileHandle(null)
        setSourceIdentity({ handle: null, path: null })
        return downloadAs(format, handle.name, data, version)
      }
    }
    if (supportsFileSystemAccess()) return false

    // No picker: the file downloads under the name chosen in the dialog.
    if (!format.editable) {
      downloadBlob(new Uint8Array(data), name, format.mimeType)
      return true
    }
    return downloadAs(format, name, data, version)
  }

  async function downloadAs(
    format: SaveFormat,
    filename: string,
    data: Uint8Array,
    version: number
  ) {
    retarget(format, { path: null, handle: null }, filename)
    downloadBlob(new Uint8Array(data), filename, format.mimeType)
    await onDownloadSuccess?.(version)
    return true
  }

  /**
   * Saves as a `.fig` the person picks a place for, as scripts and older callers expect; browsers
   * without a save picker ask for the name the download gets.
   */
  async function saveFigFileAs(): Promise<boolean> {
    const fig = figFormat()
    const fallback = getDownloadName() ?? documentFileName('Untitled', state.documentKind)
    if (IS_TAURI || supportsFileSystemAccess()) return saveAs(fig, fallback)
    const name = prompt(filesMessages.get().saveAsPrompt, fallback)
    if (!name) return false
    return saveAs(fig, name)
  }

  /** Save As from the menu or its shortcut: every format, through the app's dialog. */
  function openSaveAsDialog(): Promise<boolean> {
    return chooseSaveAs ? chooseSaveAs('menu') : saveFigFileAs()
  }

  return { saveFigFile, saveFigFileAs, openSaveAsDialog, saveAs, writeFile, currentFormat }
}
