import { writeFile as tauriWrite } from '@tauri-apps/plugin-fs'
import { createEventHook } from '@vueuse/core'
import { basename } from 'pathe'

import type { Editor, EditorState } from '@lawha/core'
import type { IORegistry } from '@lawha/core/io'
import { exportFigFile } from '@lawha/core/io/formats/fig'
import { yieldToEventLoop } from '@lawha/core/tasks'

import { createAutosave } from '@/app/document/autosave'
import { createDocumentChanges } from '@/app/document/io/changes'
import {
  documentFileName,
  documentNameFromFigPath,
  downloadNameFromPath,
  isFigArchiveName
} from '@/app/document/io/names'
import {
  createSaveActions,
  type InPlaceChoice,
  type SaveAsReason
} from '@/app/document/io/save/actions'
import { createDocumentSourceState } from '@/app/document/io/source/state'
import type { DocumentSourceAccess } from '@/app/document/io/types'
import { createDocumentRecovery } from '@/app/document/recovery'
import { recoveryEnabled } from '@/app/document/recovery/preferences'
import { saveFormatForSource, type SaveFormat } from '@/app/document/save-as/formats'
import { renderDocumentFile } from '@/app/document/save-as/render'
import { storageLocationOf } from '@/app/integrations/storage/location'
import type { StorageDocumentBinding, StorageLocation } from '@/app/integrations/storage/types'
import { cacheRecentFileCover } from '@/app/recent-files'
import { createCanvasId } from '@/app/storage/id'
import { isTauri } from '@/app/tauri/env'
import { trackDocumentFormat } from '@/app/telemetry'

type DocumentSourceState = EditorState & {
  documentName: string
  autosaveEnabled: boolean
}

export { createDocumentSourceState }

type DocumentSourceOptions = DocumentSourceAccess & {
  editor: Editor
  io: IORegistry
  state: DocumentSourceState
  /** Asks before the first save in place that loses content. */
  confirmInPlace?: (format: SaveFormat, fileName: string) => Promise<InPlaceChoice>
  /** Asks where and in which format to save. */
  chooseSaveAs?: (reason: SaveAsReason) => Promise<boolean>
  stopWatchingFile: () => void
  startWatchingFile: () => Promise<void>
  getRenderer: () => Editor['renderer']
}

export function createDocumentSourceActions({
  editor,
  io,
  state,
  confirmInPlace,
  chooseSaveAs,
  stopWatchingFile,
  startWatchingFile,
  getFileHandle,
  setFileHandle,
  getFilePath,
  setFilePath,
  getDownloadName,
  setDownloadName,
  getStorageBinding,
  setStorageBinding,
  getSaveFormat,
  setSaveFormat,
  isInPlaceConfirmed,
  setInPlaceConfirmed,
  hasWritableSource,
  setSourceIdentity,
  getSavedVersion,
  setSavedVersion,
  setLastWriteTime,
  getRenderer
}: DocumentSourceOptions) {
  const changes = createDocumentChanges(editor)

  async function saveAndTrack(save: () => Promise<boolean>) {
    const revision = changes.capture()
    const saved = await save()
    if (saved) changes.markSaved(revision)
    return saved
  }

  function buildFigFile() {
    const renderer = getRenderer()
    return exportFigFile(editor.graph, {
      ck: renderer?.ck,
      renderer: renderer ?? undefined,
      pageId: state.currentPageId,
      documentName: state.documentName,
      pause: yieldToEventLoop
    })
  }

  /**
   * A write changes the file's time, which keys its Home preview, so the sharp cover is drawn
   * again for it; without it Home falls back to the small cover inside the file. An edit made
   * while `version` was being written is not in the file, so the cover is left to the next save.
   */
  function recacheRecentCover(version: number) {
    const path = getFilePath()
    const renderer = getRenderer()
    if (!path || !renderer || !isFigArchiveName(path)) return
    if (changes.capture() !== version) return
    void cacheRecentFileCover(path, editor.graph, renderer).catch((error: unknown) => {
      console.warn('[Recent files] Could not cache the preview after saving', error)
    })
  }

  function buildRecoveryFigFile() {
    return exportFigFile(editor.graph, {
      pageId: state.currentPageId,
      documentName: state.documentName,
      pause: yieldToEventLoop
    })
  }

  const recovery = createDocumentRecovery({
    state,
    version: changes.capture,
    isEnabled: () => recoveryEnabled.value,
    buildFigFile: buildRecoveryFigFile,
    hasWritableSource
  })

  /** Whether the document came from a file in a format Lawha reads but cannot write. */
  let unwritableSource = false

  async function buildFile(format: SaveFormat): Promise<Uint8Array> {
    return (await renderDocumentFile(editor, io, format, buildFigFile)).bytes
  }

  const { saveFigFile, saveFigFileAs, openSaveAsDialog, saveAs, writeFile, currentFormat } =
    createSaveActions({
      state,
      version: changes.capture,
      buildFile,
      getSaveFormat,
      setSaveFormat,
      isInPlaceConfirmed,
      setInPlaceConfirmed,
      stopWatchingFile,
      confirmInPlace,
      chooseSaveAs,
      isUnwritableSource: () => unwritableSource,
      getFilePath,
      setFilePath,
      getFileHandle,
      setFileHandle,
      getDownloadName,
      setDownloadName,
      getStorageBinding,
      setStorageBinding,
      hasWritableSource,
      setSourceIdentity,
      setSavedVersion,
      setLastWriteTime,
      startWatchingFile: () => {
        void startWatchingFile()
      },
      onWriteSuccess: (version) => {
        recacheRecentCover(version)
        return recovery.markProtectedVersion(version)
      },
      onDownloadSuccess: (version) => recovery.markProtectedVersion(version)
    })

  const autosave = createAutosave({
    state,
    version: changes.capture,
    getSavedVersion,
    // Autosave never writes a format that loses content: only Save does, after asking.
    hasWritableSource: () => hasWritableSource() && currentFormat().losses.length === 0,
    saveCurrentDocument: async (version) => {
      const revision = changes.capture()
      const data = await buildFile(currentFormat())
      if (await writeFile(data, version)) changes.markSaved(revision)
    }
  })

  function markDocumentSaved() {
    changes.markSaved()
    setSavedVersion(changes.capture())
  }

  // Only names the person gives; a save's provisional name and the room's own are no rename.
  const renamed = createEventHook<string>()

  function renameDocument(name: string) {
    const trimmed = name.trim()
    if (state.hostRestrictions.readOnly || !trimmed || trimmed === state.documentName) return
    state.documentName = trimmed
    // Storage keeps the name with the document; a file's name is its path, which saving leaves as is.
    if (getStorageBinding()) changes.markChanged()
    void renamed.trigger(trimmed)
  }

  function setDocumentSource(
    fileName: string,
    sourceFormat: string,
    handle?: FileSystemFileHandle,
    path?: string
  ) {
    stopWatchingFile()
    setStorageBinding(null)
    const isFig = sourceFormat === 'fig'
    // A file Lawha can write is saved back to as it is, in its own format; one it only reads
    // has nowhere to save until Save As gives it one.
    const format = saveFormatForSource(sourceFormat, state.documentKind)
    setSaveFormat(format?.id ?? 'fig')
    unwritableSource = !format
    setInPlaceConfirmed(false)
    setFileHandle(format ? (handle ?? null) : null)
    setFilePath(format ? (path ?? null) : null)
    setDownloadName(format ? fileName : null)
    if (format && !isFig) state.documentName = fileName
    setSourceIdentity({ handle: handle ?? null, path: path ?? null })
    markDocumentSaved()
    void recovery.markProtectedVersion(changes.capture())
    trackDocumentFormat('document_opened', sourceFormat)
    if (isFig && (handle || path)) {
      void startWatchingFile()
    }
  }

  function setStorageDocumentSource(binding: StorageDocumentBinding, documentName: string) {
    stopWatchingFile()
    setSaveFormat('fig')
    setFileHandle(null)
    setFilePath(null)
    setDownloadName(documentFileName(documentName, state.documentKind))
    setSourceIdentity({ handle: null, path: null })
    setStorageBinding(binding)
    state.documentName = documentName
    state.autosaveEnabled = true
    markDocumentSaved()
    void recovery.markProtectedVersion(changes.capture())
  }

  function setPlannedFilePath(path: string) {
    stopWatchingFile()
    setSaveFormat('fig')
    setStorageBinding(null)
    setFileHandle(null)
    setFilePath(path)
    const downloadName = downloadNameFromPath(path)
    setDownloadName(downloadName)
    state.documentName = documentNameFromFigPath(downloadName)
  }

  let retargeting = false

  /**
   * Save to a new target; when the write fails, the document keeps the source it had. A second
   * retarget while one is in flight is refused, so a failure never restores another save's target.
   */
  async function saveToNewTarget(planTarget: () => void): Promise<boolean> {
    if (retargeting) return false
    retargeting = true
    const previous = {
      filePath: getFilePath(),
      fileHandle: getFileHandle(),
      storageBinding: getStorageBinding(),
      downloadName: getDownloadName(),
      documentName: state.documentName,
      saveFormat: getSaveFormat()
    }
    const restore = () => {
      setStorageBinding(previous.storageBinding)
      setFileHandle(previous.fileHandle)
      setFilePath(previous.filePath)
      setDownloadName(previous.downloadName)
      setSaveFormat(previous.saveFormat)
      state.documentName = previous.documentName
      if (previous.filePath || previous.fileHandle) void startWatchingFile()
    }
    planTarget()
    try {
      const saved = await saveAndTrack(() => saveFigFile({ interactive: false }))
      if (!saved) restore()
      return saved
    } catch (error) {
      restore()
      throw error
    } finally {
      retargeting = false
    }
  }

  /**
   * Saves the document at `path` in `format` without asking, as automation does: a format that
   * opens again as the document becomes where it saves, any other writes a copy.
   */
  async function saveDocumentToPath(format: SaveFormat, path: string): Promise<boolean> {
    if (!isTauri()) return false
    if (!format.editable) {
      await tauriWrite(path, await buildFile(format))
      return true
    }
    const saved = await saveToNewTarget(() => {
      setPlannedFilePath(path)
      setSaveFormat(format.id)
      setInPlaceConfirmed(true)
      if (format.id !== 'fig') state.documentName = basename(path)
    })
    if (saved && format.id === 'fig') void startWatchingFile()
    return saved
  }

  async function saveFigFileToPath(path: string): Promise<boolean> {
    // Only the desktop app writes paths; a browser would fall back to a download.
    if (!isTauri()) return false
    const saved = await saveToNewTarget(() => setPlannedFilePath(path))
    if (saved) void startWatchingFile()
    return saved
  }

  /**
   * Hand the document to `write`, such as an MCP server saving it to a path a browser cannot
   * reach, and count it saved as a download is. Where the document saves next does not change.
   */
  async function saveFigFileCopy(write: (data: Uint8Array) => Promise<void>): Promise<boolean> {
    const version = changes.capture()
    await write(await buildFigFile())
    await recovery.markProtectedVersion(version)
    return true
  }

  /** Upload the document to storage as a new stored document and keep editing it there. */
  async function saveFigFileToStorage(location: StorageLocation): Promise<boolean> {
    const saved = await saveToNewTarget(() => {
      stopWatchingFile()
      setFileHandle(null)
      setFilePath(null)
      setDownloadName(documentFileName(state.documentName, state.documentKind))
      setSaveFormat('fig')
      setStorageBinding({ ...storageLocationOf(location), documentId: createCanvasId() })
    })
    if (saved) {
      setSourceIdentity({ handle: null, path: null })
      state.autosaveEnabled = true
    }
    return saved
  }

  function startWatchingCurrentFile() {
    void startWatchingFile()
  }

  function disposeDocumentIO() {
    changes.dispose()
    stopWatchingFile()
    autosave.disposeAutosave()
    recovery.disposeRecovery()
  }

  return {
    renameDocument,
    onDocumentRenamed: renamed.on,
    setDocumentSource,
    setStorageDocumentSource,
    setPlannedFilePath,
    saveFigFileToPath,
    saveDocumentToPath,
    /** The document as a file in `format`, for automation that writes it somewhere itself. */
    renderDocumentFile: (format: SaveFormat) => buildFile(format),
    saveFigFileCopy: (write: (data: Uint8Array) => Promise<void>) =>
      saveAndTrack(() => saveFigFileCopy(write)),
    saveFigFileToStorage,
    startWatchingCurrentFile,
    disposeDocumentIO,
    saveFigFile: (options?: { interactive?: boolean }) => saveAndTrack(() => saveFigFile(options)),
    saveFigFileAs: () => saveAndTrack(saveFigFileAs),
    /** Save As with every format Lawha writes, as the menu and Shift+Mod+S open it. */
    openSaveAsDialog: () => openSaveAsDialog(),
    /** Saves as `fileName` in `format`; a format that keeps the document becomes where it saves. */
    saveDocumentAs: (format: SaveFormat, fileName: string) =>
      format.editable ? saveAndTrack(() => saveAs(format, fileName)) : saveAs(format, fileName),
    /** The format Save writes in now. */
    getSaveFormat: () => currentFormat(),
    hasUnsavedChanges: changes.hasUnsavedChanges,
    markDocumentSaved,
    markDocumentChanged: changes.markChanged,
    adoptChanges: changes.adopt,
    getStorageBinding,
    getRecoveryId: () => recovery.getRecoveryId(),
    adoptRecoverySnapshot: (id: string) => {
      changes.markChanged()
      return recovery.adoptRecoverySnapshot(id)
    },
    persistRecoveryNow: () => recovery.persistNow(),
    discardRecovery: () => recovery.discardRecovery()
  }
}
