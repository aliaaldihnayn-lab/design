import type { CharacterStyleOverride, SceneNode } from '@lawha/scene-graph'
import type { HorizontalExtent } from '@lawha/scene-graph/primitives'
import { lineHeightPixels } from '@lawha/scene-graph/text'

import { svg, type SVGNode } from '#core/io/formats/svg/node'
import { round } from '#core/io/formats/svg/paths'
import { shownTextSlice } from '#core/text/case'

/**
 * One line of a text node as the editor laid it out: the characters of `node.text` it holds
 * (`end` is exclusive and may include the newline that ends the line) and where its baseline
 * starts, in the node's own coordinates.
 */
export interface SVGTextLine {
  start: number
  end: number
  x: number
  y: number
  width: number
  /**
   * Where the characters are drawn, by index in `node.text`: the left and right edges of their
   * glyphs in the node. With them every span is placed where the editor draws it, instead of
   * after the span before it, which a renderer measures in fonts of its own.
   */
  characters?: ReadonlyMap<number, SVGCharacterEdges>
  /**
   * The face that draws each character the editor draws from another file than its text's own,
   * by index in `node.text`: a fallback font, such as for Chinese in a Latin family, or a shard of
   * a font split by unicode-range. Spans then name that face, for a renderer that draws only the
   * fonts it is given.
   */
  fallbacks?: ReadonlyMap<number, SVGFallbackFace>
}

/** A face, and which of its style's files, that draws characters their own file has no glyphs for. */
export interface SVGFallbackFace {
  family: string
  style: string
  /** 0 for the style's own file, then its shards. */
  file: number
}

export type SVGCharacterEdges = HorizontalExtent

/**
 * Measured lines of a text node, or null when this node has none. Export then keeps only the
 * text's explicit newlines, each on its own baseline.
 */
export type SVGTextLayout = (node: SceneNode) => readonly SVGTextLine[] | null

export type SpanAttrs = (
  style: CharacterStyleOverride,
  fallback?: SVGFallbackFace
) => Record<string, string | number | undefined>

interface TextPiece {
  from: number
  to: number
  style: CharacterStyleOverride | null
}

/** The text cut at its style runs; characters no run covers keep the node's own style. */
function textPieces(node: SceneNode): TextPiece[] {
  const pieces: TextPiece[] = []
  let cursor = 0
  for (const run of node.styleRuns.toSorted((a, b) => a.start - b.start)) {
    if (run.start > cursor) pieces.push({ from: cursor, to: run.start, style: null })
    const from = Math.max(cursor, run.start)
    const to = Math.min(run.start + run.length, node.text.length)
    if (to > from) pieces.push({ from, to, style: run.style })
    cursor = Math.max(cursor, to)
  }
  if (cursor < node.text.length) pieces.push({ from: cursor, to: node.text.length, style: null })
  return pieces
}

/** One unpositioned span per style run, including uncovered text in the node's own style. */
export function textStyleSpans(node: SceneNode, spanAttrs: SpanAttrs): SVGNode[] {
  return textPieces(node).map((piece) =>
    svg(
      'tspan',
      piece.style ? spanAttrs(piece.style) : {},
      shownTextSlice(node, piece.from, piece.to)
    )
  )
}

/** The left and right edges of the characters from `from` to `to` that have glyphs. */
function spanEdges(line: SVGTextLine, from: number, to: number): SVGCharacterEdges | null {
  let left = Infinity
  let right = -Infinity
  for (let index = from; index < to; index++) {
    const edges = line.characters?.get(index)
    if (!edges) continue
    left = Math.min(left, edges.left)
    right = Math.max(right, edges.right)
  }
  return left <= right ? { left, right } : null
}

/** Scripts whose letters join, which a span keeps joined only while they are drawn together. */
const RIGHT_TO_LEFT = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/u

interface FallbackSegment {
  from: number
  to: number
  fallback?: SVGFallbackFace
}

const sameFace = (a?: SVGFallbackFace, b?: SVGFallbackFace) =>
  a?.family === b?.family && a?.style === b?.style && a?.file === b?.file

/** The characters from `from` to `to` cut where the face that draws them changes. */
function fallbackSegments(line: SVGTextLine, from: number, to: number): FallbackSegment[] {
  const { fallbacks, characters } = line
  if (!fallbacks?.size) return [{ from, to }]
  const segments: FallbackSegment[] = []
  for (let index = from; index < to; index++) {
    const last = segments.at(-1)
    // A character with no glyph of its own, such as the second half of a surrogate pair, goes
    // with the one before it.
    const fallback =
      fallbacks.get(index) ?? (characters && !characters.has(index) ? last?.fallback : undefined)
    if (last && sameFace(last.fallback, fallback)) last.to = index + 1
    else segments.push({ from: index, to: index + 1, fallback })
  }
  return segments
}

/**
 * Whether a span is tracked text to write letter by letter. Letters joined by shaping, as Arabic,
 * stay one span, which keeps them joined.
 */
function placesLetters(
  node: SceneNode,
  piece: TextPiece,
  line: SVGTextLine,
  from: number,
  to: number
): boolean {
  if ((piece.style?.letterSpacing ?? node.letterSpacing).value === 0) return false
  return line.characters !== undefined && !RIGHT_TO_LEFT.test(node.text.slice(from, to))
}

/** A tracked span as one span per letter, each where the editor draws it. */
function letterSpans(
  node: SceneNode,
  line: SVGTextLine,
  from: number,
  to: number,
  y: number,
  attrs: Record<string, string | number | undefined>
): SVGNode[] {
  const spans: SVGNode[] = []
  for (let index = from; index < to; index++) {
    const edges = line.characters?.get(index)
    if (!edges || !node.text[index].trim()) continue
    // A character drawn as two code units (a surrogate pair) keeps both.
    let end = index + 1
    while (end < to && !line.characters?.has(end)) end++
    spans.push(
      svg('tspan', { x: round(edges.left), y, ...attrs }, shownTextSlice(node, index, end))
    )
  }
  return spans
}

/**
 * A right-to-left span without the spaces at its ends. Laid out right to left, a space after a
 * word sits to its left, but a renderer starting the span at its left edge in the SVG's own
 * left-to-right order puts it on the right, so the word lands a space too far left, over its
 * neighbour. Each word is placed at its own glyphs' edge instead, and the gaps stay as laid out.
 */
function trimmedRightToLeft(text: string, from: number, to: number): [number, number] {
  if (!RIGHT_TO_LEFT.test(text.slice(from, to))) return [from, to]
  let start = from
  let stop = to
  while (start < stop && /\s/.test(text[start])) start++
  while (stop > start && /\s/.test(text[stop - 1])) stop--
  return [start, stop]
}

function lineSpans(
  node: SceneNode,
  pieces: readonly TextPiece[],
  line: SVGTextLine,
  spanAttrs: SpanAttrs,
  placeTrackedLetters: boolean
): SVGNode[] {
  // The newline that ends a line is not drawn. A CR is dropped only with that LF, so a
  // literal trailing CR stays.
  let end = line.end
  if (end > line.start && node.text[end - 1] === '\n') {
    end -= 1
    if (end > line.start && node.text[end - 1] === '\r') end -= 1
  }
  const y = round(line.y)
  const spans: SVGNode[] = []
  for (const piece of pieces) {
    for (const { from, to, fallback } of fallbackSegments(
      line,
      Math.max(piece.from, line.start),
      Math.min(piece.to, end)
    )) {
      const [start, stop] = trimmedRightToLeft(node.text, from, to)
      if (stop <= start) continue
      const attrs = piece.style || fallback ? spanAttrs(piece.style ?? {}, fallback) : {}
      if (placeTrackedLetters && placesLetters(node, piece, line, from, to)) {
        spans.push(...letterSpans(node, line, from, to, y, attrs))
        continue
      }
      // Every span starts at its left edge, in either direction, since renderers disagree on
      // which side `text-anchor` and `direction` place. Without character edges the first span
      // of a line starts at the line's left edge, and the rest follow on from it.
      const left = spanEdges(line, start, stop)?.left ?? (spans.length === 0 ? line.x : null)
      const position = left === null ? {} : { x: round(left), y }
      spans.push(svg('tspan', { ...position, ...attrs }, shownTextSlice(node, start, stop)))
    }
  }
  return spans
}

/**
 * Baseline-to-baseline distance with no measured layout. A line height is pixels — a percent is
 * already that fraction of the font size — and automatic (`null` or `0`) is 1.2 times the font
 * size, the estimate text layout uses when it has no font metrics.
 */
function resolvedLineHeight(fontSize: number, lineHeight: number | null): number {
  return lineHeight || fontSize * 1.2
}

/** The line height a run contributes: its own when it sets one, otherwise the node's. */
function runLineHeight(node: SceneNode, style: CharacterStyleOverride | null): number {
  const fontSize = style?.fontSize ?? node.fontSize
  const lineHeight = style?.lineHeight !== undefined ? style.lineHeight : node.lineHeight
  return resolvedLineHeight(fontSize, lineHeightPixels(lineHeight, fontSize))
}

/**
 * The characters that set a line's height. Text excludes the LF that ends the line and the CR
 * of that CRLF, as the canvas does. An empty line is the newline that makes it.
 */
function lineHeightSpan(text: string, start: number, end: number): { from: number; to: number } {
  if (end > start && text[end - 1] === '\n') {
    let contentEnd = end - 1
    if (contentEnd > start && text[contentEnd - 1] === '\r') contentEnd -= 1
    if (contentEnd > start) return { from: start, to: contentEnd }
    return { from: end - 1, to: end }
  }
  if (end > start) return { from: start, to: end }
  // A trailing empty line has no characters of its own; the newline that opened it does.
  return { from: Math.max(0, start - 1), to: start }
}

/**
 * How far this line's baseline stands below the one before it. The line is as tall as the
 * tallest line height on it, and an empty line is as tall as the newline that makes it.
 */
function explicitLineHeight(
  node: SceneNode,
  pieces: readonly TextPiece[],
  start: number,
  end: number
): number {
  const { from, to } = lineHeightSpan(node.text, start, end)
  let height = 0
  let covered = false
  for (const piece of pieces) {
    const pieceFrom = Math.max(piece.from, from)
    const pieceTo = Math.min(piece.to, to)
    if (pieceTo <= pieceFrom) continue
    covered = true
    height = Math.max(height, runLineHeight(node, piece.style))
  }
  return covered
    ? height
    : resolvedLineHeight(node.fontSize, lineHeightPixels(node.lineHeight, node.fontSize))
}

/**
 * One line per explicit newline, for text exported without a measured layout. `x` is the
 * alignment anchor and `firstBaseline` the first line's baseline, both as the single-line
 * fallback computes them. Each later baseline stands the height of that line below the one
 * before it, as the canvas lays lines out. `null` when the text has no newline, so a single
 * line stays one `<text>`.
 */
export function explicitNewlineLines(
  node: SceneNode,
  x: number,
  firstBaseline: number
): SVGTextLine[] | null {
  if (!node.text.includes('\n')) return null
  const pieces = textPieces(node)
  const parts = node.text.split('\n')
  const lines: SVGTextLine[] = []
  let start = 0
  let y = firstBaseline
  for (const [index, part] of parts.entries()) {
    // The newline that ends a line stays inside the range, as a measured line's `end` does.
    const endsWithBreak = index < parts.length - 1
    const end = start + part.length + (endsWithBreak ? 1 : 0)
    if (index > 0) y += explicitLineHeight(node, pieces, start, end)
    lines.push({ start, end, x, y, width: node.width })
    start = end
  }
  return lines
}

/**
 * One `tspan` per style run on each laid-out line, the first of a line at its own baseline, so a
 * wrapped paragraph keeps the editor's line breaks in renderers that do not wrap SVG text. Each
 * span holds its characters in the case they are shown in.
 */
export function laidOutTextSpans(
  node: SceneNode,
  lines: readonly SVGTextLine[],
  spanAttrs: SpanAttrs,
  placeTrackedLetters = false
): SVGNode[] {
  const pieces = textPieces(node)
  return lines.flatMap((line) => lineSpans(node, pieces, line, spanAttrs, placeTrackedLetters))
}
