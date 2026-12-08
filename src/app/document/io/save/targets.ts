import { save } from '@tauri-apps/plugin-dialog'

import { DOCUMENT_EXTENSIONS } from '@lawha/core/io'
import type { DocumentKind } from '@lawha/scene-graph'

import { pickBrowserSaveFile } from '@/app/document/io/capability'
import { documentFileName } from '@/app/document/io/names'
import type { SaveFormat } from '@/app/document/save-as/formats'

/** What the save dialog calls a document's file type. */
const FILE_TYPE_NAMES: Readonly<Record<DocumentKind, string>> = {
  design: 'Figma file',
  board: 'FigJam board'
}

export async function chooseTauriFigSavePath(kind: DocumentKind) {
  return save({
    defaultPath: documentFileName('Untitled', kind),
    filters: [{ name: FILE_TYPE_NAMES[kind], extensions: [DOCUMENT_EXTENSIONS[kind]] }]
  })
}

export async function chooseBrowserFigSaveHandle(kind: DocumentKind) {
  try {
    return await pickBrowserSaveFile({
      suggestedName: documentFileName('Untitled', kind),
      types: [
        {
          description: FILE_TYPE_NAMES[kind],
          accept: { 'application/octet-stream': [`.${DOCUMENT_EXTENSIONS[kind]}`] }
        }
      ]
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') return null
    throw error
  }
}

/** The native save dialog for a file in `format`, named `fileName`; null when cancelled. */
export async function chooseTauriSavePath(format: SaveFormat, fileName: string) {
  return save({
    defaultPath: fileName,
    filters: [{ name: format.label, extensions: [format.extension] }]
  })
}

/**
 * The browser's save picker for a file in `format`: null when cancelled or when the browser has
 * no picker, which `supportsFileSystemAccess` tells apart.
 */
export async function chooseBrowserSaveHandle(format: SaveFormat, fileName: string) {
  try {
    return await pickBrowserSaveFile({
      suggestedName: fileName,
      types: [
        { description: format.label, accept: { [format.mimeType]: [`.${format.extension}`] } }
      ]
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') return null
    throw error
  }
}

/**
 * Whether the browser lets Lawha write to `handle`, asking the person when it has not yet: a file
 * opened from the open picker is readable only until they allow writing.
 */
export async function ensureWritePermission(handle: FileSystemFileHandle): Promise<boolean> {
  if (typeof handle.queryPermission !== 'function') return true
  if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true
  if (typeof handle.requestPermission !== 'function') return false
  try {
    return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted'
  } catch {
    // Asking needs a click the save did not come from, such as an autosave; the save then asks.
    return false
  }
}
