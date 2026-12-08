import { useLocalStorage } from '@vueuse/core'
import * as v from 'valibot'
import { markRaw, reactive, shallowRef, type Raw } from 'vue'

import type { DocumentKind } from '@lawha/scene-graph'

import type { InPlaceChoice, SaveAsReason } from '@/app/document/io/save/actions'

import {
  fileNameFor,
  getSaveFormat,
  listSaveFormats,
  losesContent,
  type SaveFormat
} from './formats'

/** The document a Save As is for, as its I/O offers it. */
export interface SaveAsDocument {
  state: { documentName: string; documentKind: DocumentKind }
  saveDocumentAs(format: SaveFormat, fileName: string): Promise<boolean>
  getSaveFormat(): SaveFormat
  getDocumentFilePath(): string | null
  hasWritableSource(): boolean
}

/** One Save As, from choosing a format until the file is written. */
export type SaveAsSession = {
  /** Kept raw: the session is reactive, and the document has refs of its own. */
  document: Raw<SaveAsDocument>
  formats: SaveFormat[]
  /** The chosen format's id. */
  chosen: string
  name: string
  reason: SaveAsReason
  /** Also keep a `.fig` of a document that has no file yet, when the format loses content. */
  keepFig: boolean
  state: 'ready' | 'saving' | 'error'
  error: string
  open: boolean
  settle: (saved: boolean) => void
}

/** The Save As the dialog shows, if any. */
export const saveAsSession = shallowRef<SaveAsSession | null>(null)

const MAX_REMEMBERED = 100
const rememberedSchema = v.record(v.string(), v.string())
const storedJSONSchema = v.pipe(v.string(), v.parseJson(), rememberedSchema)

/** The format each document was last saved as with Save As, by its file or name. */
const remembered = useLocalStorage<Record<string, string>>(
  'lawha:save-as-formats',
  {},
  {
    serializer: {
      read: (raw) => {
        const parsed = v.safeParse(storedJSONSchema, raw)
        return parsed.success ? parsed.output : {}
      },
      write: JSON.stringify
    }
  }
)

function documentKey(document: SaveAsDocument): string {
  return document.getDocumentFilePath() ?? document.state.documentName
}

/** The format a Save As starts on: the one this document was last saved as, else its own. */
export function initialSaveAsFormat(document: SaveAsDocument): string {
  const last = remembered.value[documentKey(document)]
  if (last && getSaveFormat(last, document.state.documentKind)) return last
  return document.getSaveFormat().id
}

function remember(document: SaveAsDocument, formatId: string) {
  const entries = Object.entries(remembered.value).filter(([key]) => key !== documentKey(document))
  remembered.value = Object.fromEntries([
    ...entries.slice(-(MAX_REMEMBERED - 1)),
    [documentKey(document), formatId]
  ])
}

/**
 * Opens Save As for `document`; resolves once the file is written (true) or the person closes it.
 * `reason` says why, such as a file the browser would not let Lawha write to.
 */
export function openSaveAs(document: SaveAsDocument, reason: SaveAsReason): Promise<boolean> {
  saveAsSession.value?.settle(false)
  return new Promise((settle) => {
    const chosen = initialSaveAsFormat(document)
    const format = getSaveFormat(chosen, document.state.documentKind)
    saveAsSession.value = reactive<SaveAsSession>({
      document: markRaw(document),
      formats: listSaveFormats(document.state.documentKind),
      chosen,
      name: format ? fileNameFor(document.state.documentName || 'Untitled', format) : 'Untitled',
      reason,
      keepFig: true,
      state: 'ready',
      error: '',
      open: true,
      settle
    })
  })
}

/** Changes the chosen format, and the name's extension with it. */
export function chooseSaveAsFormat(id: string): void {
  const session = saveAsSession.value
  const format = session && getSaveFormat(id, session.document.state.documentKind)
  if (!session || !format) return
  session.chosen = id
  session.name = fileNameFor(session.name, format)
}

/** Whether the chosen format saves a copy that keeps less than the document has. */
export function offersFigCopy(session: SaveAsSession): boolean {
  const format = getSaveFormat(session.chosen, session.document.state.documentKind)
  return (
    !!format && !format.editable && losesContent(format) && !session.document.hasWritableSource()
  )
}

export async function confirmSaveAs(): Promise<void> {
  const session = saveAsSession.value
  const format = session && getSaveFormat(session.chosen, session.document.state.documentKind)
  if (!session || !format || session.state === 'saving') return
  session.state = 'saving'
  try {
    const keepFig = offersFigCopy(session) && session.keepFig
    let saved = await session.document.saveDocumentAs(format, session.name)
    if (saved && keepFig) {
      const fig = getSaveFormat('fig', session.document.state.documentKind)
      if (fig) saved = await session.document.saveDocumentAs(fig, session.name)
    }
    session.state = 'ready'
    if (!saved) return
    remember(session.document, format.id)
    session.open = false
    session.settle(true)
  } catch (error) {
    session.state = 'error'
    session.error = error instanceof Error ? error.message : String(error)
  }
}

export function closeSaveAs(): void {
  const session = saveAsSession.value
  if (!session) return
  session.open = false
  session.settle(false)
}

/** A save in place that loses content, waiting for the person to choose. */
export type InPlaceSession = {
  format: SaveFormat
  fileName: string
  keepCopy: boolean
  dontAsk: boolean
  open: boolean
  settle: (choice: InPlaceChoice) => void
}

export const inPlaceSession = shallowRef<InPlaceSession | null>(null)

const skippedSchema = v.pipe(v.string(), v.parseJson(), v.array(v.string()))
/** Formats the person said not to ask about again. */
const skipped = useLocalStorage<string[]>('lawha:save-in-place-skip', [], {
  serializer: {
    read: (raw) => {
      const parsed = v.safeParse(skippedSchema, raw)
      return parsed.success ? parsed.output : []
    },
    write: JSON.stringify
  }
})

/** Asks, once per document, before Save writes a file in a format that loses content. */
export function askInPlaceSave(format: SaveFormat, fileName: string): Promise<InPlaceChoice> {
  if (skipped.value.includes(format.id)) return Promise.resolve('save')
  inPlaceSession.value?.settle('cancel')
  return new Promise((settle) => {
    inPlaceSession.value = reactive<InPlaceSession>({
      format,
      fileName,
      keepCopy: false,
      dontAsk: false,
      open: true,
      settle
    })
  })
}

export function answerInPlaceSave(confirmed: boolean): void {
  const session = inPlaceSession.value
  if (!session) return
  if (confirmed && session.dontAsk && !skipped.value.includes(session.format.id)) {
    skipped.value = [...skipped.value, session.format.id]
  }
  session.open = false
  session.settle(confirmed ? (session.keepCopy ? 'save-with-copy' : 'save') : 'cancel')
}
