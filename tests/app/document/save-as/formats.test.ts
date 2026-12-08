import { describe, expect, test } from 'bun:test'

import { EXPORT_FORMAT_IDS } from '@lawha/scene-graph/export-format'

import {
  fileNameFor,
  getSaveFormat,
  listSaveFormats,
  losesContent,
  saveFormatForSource
} from '@/app/document/save-as/formats'

describe('save formats', () => {
  test('every export format and the documents other apps edit can be saved as', () => {
    const ids = listSaveFormats().map((format) => format.id)
    for (const id of EXPORT_FORMAT_IDS) expect(ids).toContain(id)
    for (const id of ['fig', 'pen', 'drawio', 'ai', 'html', 'jsx', 'tailwind-jsx']) {
      expect(ids).toContain(id)
    }
    expect(new Set(ids).size).toBe(ids.length)
  })

  test('only formats that open again as the document become where Save writes', () => {
    const editable = listSaveFormats()
      .filter((format) => format.editable)
      .map((format) => format.id)
    expect(editable.toSorted()).toEqual(['drawio', 'fig', 'pen'])
  })

  test('.fig keeps everything; every other format says what it loses', () => {
    for (const format of listSaveFormats()) {
      expect(losesContent(format)).toBe(format.id !== 'fig')
    }
  })

  test('a board saves as .jam, and Illustrator as the PDF form named .ai', () => {
    expect(getSaveFormat('fig', 'board')?.extension).toBe('jam')
    const ai = getSaveFormat('ai')
    expect(ai?.extension).toBe('ai')
    expect(ai?.io).toBe('pdf')
    expect(ai?.losses).toContain('illustrator')
  })

  test('a document opened from a format Lawha writes saves back to it, and others ask', () => {
    for (const source of ['fig', 'pen', 'drawio', 'pdf', 'ai', 'pptx', 'psd']) {
      expect(saveFormatForSource(source)?.id).toBe(source)
    }
    expect(saveFormatForSource('mermaid')).toBeNull()
    expect(saveFormatForSource('html')).toBeNull()
  })

  test('the file name follows the format, keeping names with other dots', () => {
    const pen = getSaveFormat('pen')
    const psd = getSaveFormat('psd')
    if (!pen || !psd) throw new Error('formats missing')
    expect(fileNameFor('Poster.fig', pen)).toBe('Poster.pen')
    expect(fileNameFor('Poster.pen', psd)).toBe('Poster.psd')
    expect(fileNameFor('v1.2 final', psd)).toBe('v1.2 final.psd')
    expect(fileNameFor('ملصق', pen)).toBe('ملصق.pen')
    expect(fileNameFor('  ', pen)).toBe('Untitled.pen')
  })
})
