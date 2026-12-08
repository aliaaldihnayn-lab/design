import type { Size } from '@lawha/scene-graph/primitives'

import type { StorageDocumentBinding } from '@/app/integrations/storage/types'

export type DocumentSourceIdentity = Readonly<{
  handle: FileSystemFileHandle | null
  path: string | null
}>

export type DocumentSourceAccess = {
  getFileHandle: () => FileSystemFileHandle | null
  setFileHandle: (handle: FileSystemFileHandle | null) => void
  getFilePath: () => string | null
  setFilePath: (path: string | null) => void
  getDownloadName: () => string | null
  setDownloadName: (name: string | null) => void
  getStorageBinding: () => StorageDocumentBinding | null
  setStorageBinding: (binding: StorageDocumentBinding | null) => void
  /** The format Save writes the document's file in: `fig`, or the format it was opened from. */
  getSaveFormat: () => string
  setSaveFormat: (format: string) => void
  /** Whether the person agreed, for this document, to a save in place that loses content. */
  isInPlaceConfirmed: () => boolean
  setInPlaceConfirmed: (confirmed: boolean) => void
  /** Whether saving writes in place rather than asking for a location. */
  hasWritableSource: () => boolean
  setSourceIdentity: (identity: DocumentSourceIdentity) => void
  getSavedVersion: () => number
  setSavedVersion: (version: number) => void
  setLastWriteTime: (time: number) => void
}

export type ViewportSize = Size
