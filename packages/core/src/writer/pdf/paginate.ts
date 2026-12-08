import type { HorizontalExtent } from '@lawha/scene-graph/primitives'

import type { PageSetup } from '#core/writer/model'

import { borderOps, extentOf, offset, placeCells, rowBands, type LaidCell } from './cells'
import type { FlowBlock, ParagraphBlock, RunStyle, TableBlock } from './flow'
import type { FontSet } from './fonts'
import { cachedLayoutLines, layoutLines, type FieldText, type GlyphPiece, type Line } from './lines'

/**
 * Pages: the body's blocks flowed into each page's text area, a paragraph split between pages
 * at a line, a table at a row, explicit page and section breaks honoured (each section on its
 * own page size), and every page given its header, footer and page number. Coordinates are
 * points from the page's top-left corner.
 */

export type DrawOp =
  | { kind: 'glyphs'; piece: GlyphPiece; x: number; baseline: number; spaceExtra: number }
  | { kind: 'image'; src: string; x: number; y: number; width: number; height: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number; color: string }
  | { kind: 'link'; x: number; y: number; width: number; height: number; href: string }
  | { kind: 'watermark'; piece: GlyphPiece; cx: number; cy: number }

export interface LaidOutPage {
  width: number
  height: number
  ops: DrawOp[]
}

const PT_PER_TWIP = 1 / 20
const CELL_PADDING = 5.4
const CELL_PADDING_Y = 2
const MARKER_GAP = 6

type Frame = HorizontalExtent

export interface PaginateSection {
  page: PageSetup
  header: FlowBlock[]
  footer: FlowBlock[]
}

export interface PaginateInput {
  blocks: FlowBlock[]
  /** Each section's page setup, header and footer, the last one the document's own. */
  sectionFor: (section: number) => PaginateSection
  footnotes: Array<{ number: number; blocks: FlowBlock[] }>
  watermark: GlyphPiece | null
  fonts: FontSet
  /** Page numbers of the headings a table of contents lists, from a first pass. */
  headingPages?: readonly number[]
  pageCount?: number
}

export interface PaginateResult {
  pages: LaidOutPage[]
  headingPages: number[]
}

function lineX(line: Line, frame: Frame, block: ParagraphBlock, width: number) {
  const start = block.rtl ? 'right' : 'left'
  const end = block.rtl ? 'left' : 'right'
  const align = { start, justify: start, end }[block.align as string] ?? block.align
  const available = frame.right - frame.left
  const justify = block.align === 'justify' && !line.last && line.spaces > 0
  const spaceExtra = justify ? Math.max(0, (available - width) / line.spaces) : 0
  if (justify) return { x: frame.left, spaceExtra }
  if (align === 'right') return { x: frame.right - width, spaceExtra }
  if (align === 'center') return { x: frame.left + (available - width) / 2, spaceExtra }
  return { x: frame.left, spaceExtra }
}

/** The ops of one line, its top at `top`. */
function lineOps(
  line: Line,
  frame: Frame,
  block: ParagraphBlock,
  top: number,
  extraWidth = 0
): DrawOp[] {
  const ops: DrawOp[] = []
  const { x, spaceExtra } = lineX(line, frame, block, line.width + extraWidth)
  const baseline = top + (line.height - line.ascent - line.descent) / 2 + line.ascent
  let cx = x
  for (const piece of line.pieces) {
    if (piece.kind === 'image') {
      ops.push({
        kind: 'image',
        src: piece.src,
        x: cx,
        y: baseline - piece.height,
        width: piece.width,
        height: piece.height
      })
      cx += piece.width
      continue
    }
    const spaces = piece.text.split(' ').length - 1
    const width = piece.width + spaces * spaceExtra
    const style: RunStyle = piece.style
    const ascent = (piece.size * piece.face.ascender) / piece.face.upem
    const descent = (-piece.size * piece.face.descender) / piece.face.upem
    const glyphTop = baseline - piece.rise - ascent
    if (style.background) {
      ops.push({
        kind: 'rect',
        x: cx,
        y: glyphTop,
        width,
        height: ascent + descent,
        color: style.background
      })
    }
    ops.push({ kind: 'glyphs', piece, x: cx, baseline: baseline - piece.rise, spaceExtra })
    const thickness = Math.max(0.5, piece.size * 0.06)
    if (style.underline) {
      ops.push({
        kind: 'rect',
        x: cx,
        y: baseline - piece.rise + piece.size * 0.12,
        width,
        height: thickness,
        color: style.color
      })
    }
    if (style.strike) {
      ops.push({
        kind: 'rect',
        x: cx,
        y: baseline - piece.rise - piece.size * 0.28,
        width,
        height: thickness,
        color: style.color
      })
    }
    if (style.link) {
      ops.push({
        kind: 'link',
        x: cx,
        y: glyphTop,
        width,
        height: ascent + descent,
        href: style.link
      })
    }
    cx += width
  }
  return ops
}

/** A list marker beside the first line, in its first run's style, on the start side. */
function markerOps(
  block: ParagraphBlock,
  frame: Frame,
  top: number,
  line: Line,
  fonts: FontSet
): DrawOp[] {
  if (!block.marker) return []
  const style = block.runs.at(0)?.style
  if (!style) return []
  const marker: ParagraphBlock = {
    ...block,
    runs: [{ kind: 'text', text: block.marker, style: { ...style, link: null, underline: false } }],
    marker: null,
    align: 'start'
  }
  const markerLine = layoutLines(marker, 1000, fonts, () => '').at(0)
  if (!markerLine) return []
  const left = block.rtl ? frame.right + MARKER_GAP : frame.left - MARKER_GAP - markerLine.width
  const shifted = { ...markerLine, height: line.height, ascent: line.ascent, descent: line.descent }
  return lineOps(
    shifted,
    { left, right: left + markerLine.width },
    { ...marker, align: 'left' },
    top
  )
}

/** The frame a paragraph's lines fill, its indent taken from the start side. */
function paragraphFrame(block: ParagraphBlock, frame: Frame): Frame {
  return block.rtl
    ? { left: frame.left, right: frame.right - block.indent }
    : { left: frame.left + block.indent, right: frame.right }
}

/** A table of contents entry's page number, at the end of its last line. */
function tocNumberOps(
  block: ParagraphBlock,
  frame: Frame,
  top: number,
  line: Line,
  page: number | undefined,
  fonts: FontSet
): DrawOp[] {
  const style = block.runs.at(0)?.style
  if (page === undefined || !style) return []
  const entry: ParagraphBlock = {
    ...block,
    runs: [{ kind: 'text', text: String(page), style }],
    toc: false,
    align: block.rtl ? 'left' : 'right'
  }
  const numberLine = layoutLines(entry, 1000, fonts, () => '').at(0)
  if (!numberLine) return []
  const shifted = { ...numberLine, height: line.height, ascent: line.ascent, descent: line.descent }
  return lineOps(shifted, frame, entry, top)
}

const pageOf = (setup: PageSetup): LaidOutPage => ({
  width: setup.width * PT_PER_TWIP,
  height: setup.height * PT_PER_TWIP,
  ops: []
})

class Paginator {
  private setup: PageSetup
  private page: LaidOutPage
  readonly pages: LaidOutPage[]
  /** Each page's setup, by page. */
  private readonly setups: PageSetup[]
  /** Each page's section, by page. */
  private readonly pageSections: number[]
  private y: number
  private empty = true
  private section = 0
  readonly headingPages: number[] = []
  private tocIndex = 0

  constructor(private readonly input: PaginateInput) {
    this.setup = input.sectionFor(0).page
    this.page = pageOf(this.setup)
    this.pages = [this.page]
    this.setups = [this.setup]
    this.pageSections = [0]
    this.y = this.setup.margins.top * PT_PER_TWIP
  }

  private get frame(): Frame {
    return {
      left: this.setup.margins.left * PT_PER_TWIP,
      right: (this.setup.width - this.setup.margins.right) * PT_PER_TWIP
    }
  }

  private get bottom(): number {
    return (this.setup.height - this.setup.margins.bottom) * PT_PER_TWIP
  }

  private open(setup: PageSetup) {
    this.setup = setup
    this.page = pageOf(setup)
    this.pages.push(this.page)
    this.setups.push(setup)
    this.pageSections.push(this.section)
    this.y = setup.margins.top * PT_PER_TWIP
    this.empty = true
  }

  private field: FieldText = (field) =>
    field === 'pageNumber' ? String(this.pages.length) : String(this.input.pageCount ?? '')

  flow(blocks: readonly FlowBlock[]) {
    for (const block of blocks) this.place(block)
  }

  /** `flow`, pausing once a slice of layout has run its time. */
  async flowSliced(blocks: readonly FlowBlock[], pause: () => Promise<void>) {
    let deadline = performance.now() + PAGINATE_SLICE_MS
    for (const block of blocks) {
      if (performance.now() >= deadline) {
        await pause()
        deadline = performance.now() + PAGINATE_SLICE_MS
      }
      this.place(block)
    }
  }

  private place(block: FlowBlock) {
    if (block.kind === 'pageBreak') this.open(this.setup)
    else if (block.kind === 'sectionBreak') {
      this.section += 1
      this.open(this.input.sectionFor(this.section).page)
    } else if (block.kind === 'paragraph') this.paragraph(block)
    else this.table(block)
  }

  private paragraph(block: ParagraphBlock) {
    const frame = paragraphFrame(block, this.frame)
    const lines = cachedLayoutLines(block, frame.right - frame.left, this.input.fonts, this.field)
    if (!this.empty) this.y += block.spaceBefore
    if (block.heading !== null && block.heading <= 3 && !block.toc) {
      this.headingPages.push(this.pages.length)
    }
    const tocPage = block.toc ? this.input.headingPages?.[this.tocIndex++] : undefined
    lines.forEach((line, index) => {
      if (!this.empty && this.y + line.height > this.bottom) this.open(this.setup)
      if (index === 0)
        this.page.ops.push(...markerOps(block, frame, this.y, line, this.input.fonts))
      this.page.ops.push(...lineOps(line, frame, block, this.y))
      if (block.toc && index === lines.length - 1) {
        this.page.ops.push(...tocNumberOps(block, frame, this.y, line, tocPage, this.input.fonts))
      }
      this.y += line.height
      this.empty = false
    })
    this.y += block.spaceAfter
  }

  private table(block: TableBlock) {
    const frame = this.frame
    const tableWidth = frame.right - frame.left
    const widths = block.columns.map((fraction) => fraction * tableWidth)
    const placed = placeCells(block.rows)
    const laid = placed.map((cell) => {
      const { left, right } = cellEdges(cell.column, cell.cell.colspan, widths, frame, block.rtl)
      const inner = { left: left + CELL_PADDING, right: right - CELL_PADDING }
      return {
        ...cell,
        left,
        right,
        ...blocksInFrame(cell.cell.blocks, inner, this.input.fonts, this.field)
      }
    })
    // A row is as tall as its tallest cell that ends in it; a cell running down several rows
    // makes its last row taller when the rows it spans are too short for it.
    const heights = block.rows.map(() => 0)
    for (const entry of [...laid].sort((a, b) => a.cell.rowspan - b.cell.rowspan)) {
      const last = Math.min(block.rows.length, entry.row + entry.cell.rowspan) - 1
      const spanned = heights.slice(entry.row, last + 1).reduce((a, b) => a + b, 0)
      const needed = entry.height + 2 * CELL_PADDING_Y
      if (needed > spanned) heights[last] = (heights[last] ?? 0) + needed - spanned
    }
    for (const band of rowBands(placed, block.rows.length)) {
      const bandHeight = heights.slice(band.from, band.to).reduce((a, b) => a + b, 0)
      const pageHeight = this.bottom - this.setup.margins.top * PT_PER_TWIP
      if (bandHeight > pageHeight) {
        // Taller than a page: it starts here and breaks between its lines, as Word lets rows.
        this.splitBand(laid, band, heights)
        continue
      }
      if (!this.empty && this.y + bandHeight > this.bottom) this.open(this.setup)
      const tops: number[] = []
      let y = this.y
      for (let row = band.from; row < band.to; row += 1) {
        tops[row] = y
        y += heights[row] ?? 0
      }
      for (const entry of laid) {
        if (entry.row < band.from || entry.row >= band.to) continue
        const top = tops[entry.row] ?? this.y
        const last = Math.min(band.to, entry.row + entry.cell.rowspan)
        const height = heights.slice(entry.row, last).reduce((a, b) => a + b, 0)
        const background = entry.cell.background ?? (entry.cell.header ? '#f2f2f2' : null)
        if (background) {
          this.page.ops.push({
            kind: 'rect',
            x: entry.left,
            y: top,
            width: entry.right - entry.left,
            height,
            color: background
          })
        }
        this.page.ops.push(...entry.ops.map((op) => offset(op, top + CELL_PADDING_Y)))
        this.page.ops.push(...borderOps(entry.left, top, entry.right - entry.left, height))
      }
      this.y = y
      this.empty = false
    }
    this.y += 6
  }

  /**
   * Draws rows too tall for any page across as many pages as they need: each page takes the
   * lines and pictures that end above its bottom, and every cell is boxed on each page it
   * reaches. A line is never cut, so the band breaks between lines.
   */
  private splitBand(
    laid: ReadonlyArray<LaidCell>,
    band: { from: number; to: number },
    heights: readonly number[]
  ) {
    const tops: number[] = []
    let bandHeight = 0
    for (let row = band.from; row < band.to; row += 1) {
      tops[row] = bandHeight
      bandHeight += heights[row] ?? 0
    }
    const cells = laid
      .filter((entry) => entry.row >= band.from && entry.row < band.to)
      .map((entry) => {
        const top = tops[entry.row] ?? 0
        const last = Math.min(band.to, entry.row + entry.cell.rowspan)
        return { entry, top, height: heights.slice(entry.row, last).reduce((a, b) => a + b, 0) }
      })
    const items = cells.flatMap(({ entry, top }) =>
      entry.ops.map((op) => extentOf(offset(op, top + CELL_PADDING_Y)))
    )
    let start = 0
    let pending = items
    for (;;) {
      const end = start + (this.bottom - this.y)
      const fits = pending.filter((item) => item.bottom <= end)
      // One item taller than a whole page goes on it anyway, so the loop always moves on.
      const here = fits.length ? fits : pending.slice(0, 1)
      const shift = this.y - start
      for (const { entry, top, height } of cells) {
        const from = Math.max(top, start)
        const to = Math.min(top + height, end, bandHeight)
        if (to <= from) continue
        const background = entry.cell.background ?? (entry.cell.header ? '#f2f2f2' : null)
        const width = entry.right - entry.left
        if (background) {
          this.page.ops.push({
            kind: 'rect',
            x: entry.left,
            y: from + shift,
            width,
            height: to - from,
            color: background
          })
        }
        this.page.ops.push(...borderOps(entry.left, from + shift, width, to - from))
      }
      this.page.ops.push(...here.map((item) => offset(item.op, shift)))
      this.empty = false
      pending = pending.filter((item) => !here.includes(item))
      if (!pending.length) {
        this.y += bandHeight - start
        return
      }
      start = Math.min(...pending.map((item) => item.top))
      this.open(this.setup)
    }
  }

  /** Each page's header, footer and watermark, once the body is laid out. */
  decorate() {
    const { fonts } = this.input
    this.pages.forEach((page, index) => {
      const setup = this.setups[index] ?? this.setup
      const frame = {
        left: setup.margins.left * PT_PER_TWIP,
        right: (setup.width - setup.margins.right) * PT_PER_TWIP
      }
      const field: FieldText = (kind) =>
        kind === 'pageNumber' ? String(index + 1) : String(this.pages.length)
      if (this.input.watermark) {
        page.ops.unshift({
          kind: 'watermark',
          piece: this.input.watermark,
          cx: page.width / 2,
          cy: page.height / 2
        })
      }
      const section = this.input.sectionFor(this.pageSections[index] ?? 0)
      if (section.header.length) {
        const header = blocksInFrame(section.header, frame, fonts, field)
        page.ops.push(...header.ops.map((op) => offset(op, setup.margins.header * PT_PER_TWIP)))
      }
      if (section.footer.length) {
        const footer = blocksInFrame(section.footer, frame, fonts, field)
        const top = page.height - setup.margins.footer * PT_PER_TWIP - footer.height
        page.ops.push(...footer.ops.map((op) => offset(op, top)))
      }
    })
  }

  footnotes() {
    const notes = this.input.footnotes
    if (!notes.length) return
    const frame = this.frame
    this.y += 12
    if (this.y + 20 > this.bottom) this.open(this.setup)
    this.page.ops.push({
      kind: 'rect',
      x: frame.left,
      y: this.y,
      width: (frame.right - frame.left) / 3,
      height: 0.5,
      color: '#000000'
    })
    this.y += 6
    for (const note of notes) {
      const blocks = note.blocks.map((block, index) =>
        block.kind === 'paragraph'
          ? {
              ...block,
              indent: 14,
              spaceAfter: 2,
              marker: index === 0 ? String(note.number) : null,
              runs: block.runs.map((run) => ({ ...run, style: { ...run.style, size: 9 } }))
            }
          : block
      )
      this.flow(blocks)
    }
  }
}

/** A cell's left and right edges; a right-to-left table puts its first column on the right. */
function cellEdges(
  column: number,
  span: number,
  widths: readonly number[],
  frame: Frame,
  rtl: boolean
) {
  const width = widths.slice(column, column + span).reduce((a, b) => a + b, 0)
  const before = widths.slice(0, column).reduce((a, b) => a + b, 0)
  const left = rtl ? frame.right - before - width : frame.left + before
  return { left, right: left + width }
}

/** Blocks laid out in a frame that does not break across pages, as in a cell or a header. */
export function blocksInFrame(
  blocks: readonly FlowBlock[],
  frame: Frame,
  fonts: FontSet,
  field: FieldText
): { ops: DrawOp[]; height: number } {
  const ops: DrawOp[] = []
  let y = 0
  let first = true
  for (const block of blocks) {
    if (block.kind !== 'paragraph') continue
    const inner = paragraphFrame(block, frame)
    if (!first) y += block.spaceBefore
    const lines = cachedLayoutLines(block, inner.right - inner.left, fonts, field)
    for (const [index, line] of lines.entries()) {
      if (index === 0) ops.push(...markerOps(block, inner, y, line, fonts))
      ops.push(...lineOps(line, inner, block, y))
      y += line.height
    }
    y += block.spaceAfter
    first = false
  }
  return { ops, height: y }
}

/** Lays the body out on pages, with headers, footers and page numbers on each. */
export function paginate(input: PaginateInput): PaginateResult {
  const paginator = new Paginator(input)
  paginator.flow(input.blocks)
  paginator.footnotes()
  paginator.decorate()
  return { pages: paginator.pages, headingPages: paginator.headingPages }
}

/** How long pagination lays out between pauses, in milliseconds. */
const PAGINATE_SLICE_MS = 12

/**
 * `paginate`, giving the event loop a turn between slices of layout, for a host that keeps
 * working while a long document exports. The pages are the same.
 */
export async function paginateSliced(
  input: PaginateInput,
  pause: () => Promise<void>
): Promise<PaginateResult> {
  const paginator = new Paginator(input)
  await paginator.flowSliced(input.blocks, pause)
  paginator.footnotes()
  paginator.decorate()
  return { pages: paginator.pages, headingPages: paginator.headingPages }
}
