import { afterEach, describe, expect, test, vi } from 'bun:test'

import { createDefaultEditorState } from '@lawha/core'

import * as capability from '@/app/document/io/capability'
import { createSaveActions, type InPlaceChoice } from '@/app/document/io/save/actions'
import * as saveTargets from '@/app/document/io/save/targets'
import { createDocumentSourceState } from '@/app/document/io/source/state'
import { getSaveFormat, type SaveFormat } from '@/app/document/save-as/formats'

import { asDouble } from '#tests/helpers/doubles'

/** A file handle that keeps what is written to it. */
function fileHandle(name: string) {
  const writes: Uint8Array[] = []
  const handle = asDouble<FileSystemFileHandle>({
    kind: 'file',
    name,
    queryPermission: vi.fn(async () => 'granted'),
    createWritable: vi.fn(async () => ({
      write: vi.fn(async (data: Uint8Array) => {
        writes.push(data)
      }),
      close: vi.fn(async () => undefined)
    }))
  })
  return { handle, writes }
}

function harness(options: { confirm?: InPlaceChoice } = {}) {
  const source = createDocumentSourceState()
  const state = { ...createDefaultEditorState('page'), documentName: 'Poster' }
  const confirmInPlace = vi.fn(async () => options.confirm ?? 'save')
  const chooseSaveAs = vi.fn(async () => true)
  const built: string[] = []
  const actions = createSaveActions({
    ...source,
    state,
    version: () => 1,
    // Each format's bytes name it, so a test reads which format a file was written in.
    buildFile: (format: SaveFormat) => {
      built.push(format.id)
      return new TextEncoder().encode(format.id)
    },
    startWatchingFile: vi.fn(),
    stopWatchingFile: vi.fn(),
    confirmInPlace,
    chooseSaveAs
  })
  return { source, state, actions, confirmInPlace, chooseSaveAs, built }
}

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes)

function format(id: string): SaveFormat {
  const found = getSaveFormat(id)
  if (!found) throw new Error(`No ${id}`)
  return found
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('where Save writes', () => {
  test('Save As .pen makes the .pen file where Save writes, in .pen', async () => {
    const { actions, source, state } = harness()
    const pen = fileHandle('Poster.pen')
    vi.spyOn(capability, 'supportsFileSystemAccess').mockReturnValue(true)
    vi.spyOn(saveTargets, 'chooseBrowserSaveHandle').mockResolvedValue(pen.handle)

    expect(await actions.saveAs(format('pen'), 'Poster')).toBe(true)
    expect(source.getSaveFormat()).toBe('pen')
    expect(source.getFileHandle()).toBe(pen.handle)
    expect(state.documentName).toBe('Poster.pen')

    expect(await actions.saveFigFile()).toBe(true)
    expect(pen.writes.map(text)).toEqual(['pen', 'pen'])
  })

  test('Save As a format that loses content saves a copy and keeps the target', async () => {
    const { actions, source } = harness()
    const original = fileHandle('Poster.fig')
    source.setFileHandle(original.handle)
    const copy = fileHandle('Poster.psd')
    vi.spyOn(capability, 'supportsFileSystemAccess').mockReturnValue(true)
    vi.spyOn(saveTargets, 'chooseBrowserSaveHandle').mockResolvedValue(copy.handle)

    expect(await actions.saveAs(format('psd'), 'Poster')).toBe(true)
    expect(copy.writes.map(text)).toEqual(['psd'])
    expect(source.getFileHandle()).toBe(original.handle)
    expect(source.getSaveFormat()).toBe('fig')

    await actions.saveFigFile()
    expect(original.writes.map(text)).toEqual(['fig'])
  })

  test('a file opened as PSD saves back to itself as PSD after asking once', async () => {
    const { actions, source, confirmInPlace } = harness()
    const psd = fileHandle('Poster.psd')
    source.setFileHandle(psd.handle)
    source.setSaveFormat('psd')

    await actions.saveFigFile()
    await actions.saveFigFile()
    expect(confirmInPlace).toHaveBeenCalledTimes(1)
    expect(psd.writes.map(text)).toEqual(['psd', 'psd'])
  })

  test('cancelling the warning writes nothing', async () => {
    const { actions, source } = harness({ confirm: 'cancel' })
    const pdf = fileHandle('Poster.pdf')
    source.setFileHandle(pdf.handle)
    source.setSaveFormat('pdf')

    expect(await actions.saveFigFile()).toBe(false)
    expect(pdf.writes).toEqual([])
  })

  test('a .fig copy is kept beside the file when asked', async () => {
    const { actions, source, built } = harness({ confirm: 'save-with-copy' })
    const pptx = fileHandle('Deck.pptx')
    const fig = fileHandle('Deck.fig')
    source.setFileHandle(pptx.handle)
    source.setSaveFormat('pptx')
    vi.spyOn(capability, 'supportsFileSystemAccess').mockReturnValue(true)
    const picker = vi.spyOn(saveTargets, 'chooseBrowserSaveHandle').mockResolvedValue(fig.handle)

    await actions.saveFigFile()
    expect(built).toEqual(['fig', 'pptx'])
    expect(picker.mock.calls[0]?.[1]).toBe('Deck.fig')
    expect(fig.writes.map(text)).toEqual(['fig'])
    expect(pptx.writes.map(text)).toEqual(['pptx'])
  })

  test('a file the browser will not let Lawha write asks where to save instead', async () => {
    const { actions, source, chooseSaveAs } = harness()
    const denied = fileHandle('Poster.pen')
    Reflect.set(
      denied.handle,
      'queryPermission',
      vi.fn(async () => 'prompt')
    )
    Reflect.set(
      denied.handle,
      'requestPermission',
      vi.fn(async () => 'denied')
    )
    source.setFileHandle(denied.handle)
    source.setSaveFormat('pen')

    await actions.saveFigFile()
    expect(chooseSaveAs).toHaveBeenCalledWith('permission')
    expect(denied.writes).toEqual([])
  })

  test('a document from a format Lawha only reads opens Save As, and automation never does', async () => {
    const source = createDocumentSourceState()
    const chooseSaveAs = vi.fn(async () => true)
    const actions = createSaveActions({
      ...source,
      state: { ...createDefaultEditorState('page'), documentName: 'Flow' },
      version: () => 1,
      buildFile: () => new Uint8Array([1]),
      startWatchingFile: vi.fn(),
      stopWatchingFile: vi.fn(),
      chooseSaveAs,
      isUnwritableSource: () => true
    })
    vi.spyOn(capability, 'supportsFileSystemAccess').mockReturnValue(true)
    vi.spyOn(saveTargets, 'chooseBrowserSaveHandle').mockResolvedValue(null)

    await actions.saveFigFile()
    expect(chooseSaveAs).toHaveBeenCalledWith('unwritable')
    chooseSaveAs.mockClear()
    await actions.saveFigFile({ interactive: false })
    expect(chooseSaveAs).not.toHaveBeenCalled()
  })

  test('a new document saves as .fig where the person picks', async () => {
    const { actions, chooseSaveAs, source } = harness()
    const fig = fileHandle('Poster.fig')
    vi.spyOn(capability, 'supportsFileSystemAccess').mockReturnValue(true)
    const picker = vi.spyOn(saveTargets, 'chooseBrowserSaveHandle').mockResolvedValue(fig.handle)

    expect(await actions.saveFigFile()).toBe(true)
    expect(chooseSaveAs).not.toHaveBeenCalled()
    expect(picker.mock.calls[0]?.[0].id).toBe('fig')
    expect(source.getFileHandle()).toBe(fig.handle)
    expect(fig.writes.map(text)).toEqual(['fig'])
  })
})
