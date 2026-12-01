import { fromUint8Array } from 'js-base64'

import type {
  Effect,
  Fill,
  FontVariation,
  ImageAdjustments,
  SceneGraph,
  SceneNode
} from '@lawha/scene-graph'
import {
  colorToHex,
  colorToDisplayCSS,
  getDefaultRenderColorSpace,
  type RenderColorSpace
} from '@lawha/scene-graph/color'
import {
  gradientPoint,
  invertGradientTransform,
  isIdentityGradientTransform
} from '@lawha/scene-graph/gradient'
import { imageMimeType } from '@lawha/scene-graph/images'
import type { Color } from '@lawha/scene-graph/primitives'

import { patternTileLayout, resolvePatternSource, wrappedPositions } from '#core/canvas/fills'
import { hasAdjustments } from '#core/canvas/image-adjust'
import type { FontFaceRef } from '#core/text/font/faces'

import { svg, type SVGNode } from './node'
import { round } from './paths'
import type { SVGTextLayout } from './text/lines'

/**
 * A face text is drawn in, with what sets its axes: the font size the optical size follows unless
 * `opticalSizeFromFontSize` is off, and the axes the text sets.
 */
export interface SVGFontRequest extends FontFaceRef {
  /** Which of the style's files draws the text, 0 for its own then its shards; 0 when left out. */
  file?: number
  fontSize: number
  variations: readonly FontVariation[]
  opticalSizeFromFontSize: boolean
}

/** The family to name a font face by instead of its own, or null to keep the face. */
export type SVGFontAlias = (font: SVGFontRequest) => string | null

/** A paint as SVG writes it: the `fill` or `stroke` value and the opacity to give it. */
export interface SVGPaint {
  color: string | null
  opacity: number | undefined
}

/**
 * Draws a text layer's content in elements of the drawer's own, in the layer's coordinates, such
 * as glyphs a PDF shows by ID; null draws the text as SVG text. `paint` writes a fill or stroke
 * paint of the layer, adding the definitions a gradient needs.
 */
export type SVGTextDrawer = (node: SceneNode, paint: (paint: Fill) => SVGPaint) => SVGNode[] | null

/** Bakes adjustments into image bytes for embedding; null keeps the original. */
export type SVGImageAdjust = (bytes: Uint8Array, adjust: ImageAdjustments) => Uint8Array | null

export interface SVGExportContext {
  defs: SVGNode[]
  defIdCounter: number
  graph: SceneGraph
  colorSpace: RenderColorSpace
  /** Starts every def id, so SVGs inlined on one page cannot reference each other's defs. */
  idPrefix?: string
  /** Paints drawn in `currentColor`, such as an icon's tinted paths, so CSS `color` sets them. */
  tint?: (node: SceneNode) => readonly ('fill' | 'stroke')[]
  /** Measured line breaks. Without them, only explicit newlines start a new baseline. */
  textLayout?: SVGTextLayout
  imageAdjust?: SVGImageAdjust
  fontAlias?: SVGFontAlias
  /** Places each letter of tracked text where the editor draws it, for readers without tracking. */
  placeTrackedLetters?: boolean
  drawText?: SVGTextDrawer
  /** Draws the layer a pattern fill tiles, at its own origin; without it patterns are dropped. */
  renderPatternTile?: (source: SceneNode) => SVGNode | null
  /** The pattern sources being drawn, so a tile filled with a pattern of itself stops. */
  patternSources?: Set<string>
}

export function nextDefId(ctx: SVGExportContext, prefix: string): string {
  return `${ctx.idPrefix ?? ''}${prefix}${ctx.defIdCounter++}`
}

export function formatColor(
  color: Color,
  opacity = 1,
  colorSpace: RenderColorSpace = getDefaultRenderColorSpace()
): string {
  const alphaColor = { ...color, a: color.a * opacity }
  if (colorSpace === 'display-p3') {
    return colorToDisplayCSS(alphaColor, { colorSpace })
  }
  // Hex has no alpha. Stops and shadows already emit theirs; solid fills use `solidFillOpacity`.
  return colorToHex(alphaColor)
}

/**
 * A solid paint's SVG color. The canvas paints `opacity` and drops color alpha: `setAlphaf`
 * replaces it, and `.pen` stores a hex alpha in both fields. Display P3 carries that painted
 * alpha in the color. sRGB hex cannot, so `solidFillOpacity` emits it beside the color.
 */
export function formatSolidColor(
  color: Color,
  opacity: number,
  colorSpace: RenderColorSpace
): string {
  if (colorSpace === 'display-p3') {
    return formatColor({ ...color, a: 1 }, round(opacity), colorSpace)
  }
  return formatColor(color, 1, colorSpace)
}

/**
 * `fill-opacity` for a solid paint. Omitted at full opacity so an opaque export stays unchanged.
 * Display P3 already carries the same alpha in the color `formatSolidColor` returns, unless
 * `separate` is set because that color was replaced and can no longer carry it.
 */
export function solidFillOpacity(
  fill: Fill,
  colorSpace: RenderColorSpace,
  separate = false
): number | undefined {
  if (fill.type !== 'SOLID' || (colorSpace === 'display-p3' && !separate)) return undefined
  const alpha = round(fill.opacity)
  return alpha < 1 ? alpha : undefined
}

function createGradientDef(
  fill: Fill,
  node: SceneNode,
  ctx: SVGExportContext
): { id: string; node: SVGNode } | null {
  const stops = fill.gradientStops
  const t = fill.gradientTransform
  if (!stops || !t) return null

  const stopNodes = stops.map((s) =>
    svg('stop', {
      offset: `${round(s.position * 100)}%`,
      'stop-color': formatColor(s.color, 1, ctx.colorSpace),
      'stop-opacity': s.color.a < 1 ? round(s.color.a) : undefined
    })
  )

  const id = nextDefId(ctx, 'grad')

  // Gradient space in bounding-box units, mapped onto the layer as the canvas draws it.
  const toLayer = invertGradientTransform(t)
  const transform = isIdentityGradientTransform(toLayer)
    ? undefined
    : `matrix(${[toLayer.m00, toLayer.m10, toLayer.m01, toLayer.m11, toLayer.m02, toLayer.m12].map((v) => round(v, 6)).join(' ')})`

  if (fill.type === 'GRADIENT_LINEAR') {
    return {
      id,
      node: svg(
        'linearGradient',
        {
          id,
          x1: 0,
          y1: 0.5,
          x2: 1,
          y2: 0.5,
          gradientUnits: 'objectBoundingBox',
          gradientTransform: transform
        },
        ...stopNodes
      )
    }
  }

  // SVG has no diamond gradient, so a diamond exports as the radial one it is closest to.
  if (fill.type === 'GRADIENT_RADIAL' || fill.type === 'GRADIENT_DIAMOND') {
    return {
      id,
      node: svg(
        'radialGradient',
        {
          id,
          cx: 0.5,
          cy: 0.5,
          r: 0.5,
          gradientUnits: 'objectBoundingBox',
          gradientTransform: transform
        },
        ...stopNodes
      )
    }
  }

  // Nor an angular one: it exports as a radial gradient around its centre.
  if (fill.type === 'GRADIENT_ANGULAR') {
    const center = gradientPoint(t, { x: 0.5, y: 0.5 })
    const cx = round(center.x * node.width)
    const cy = round(center.y * node.height)
    const r = Math.max(node.width, node.height)
    return {
      id,
      node: svg('radialGradient', { id, cx, cy, r, gradientUnits: 'userSpaceOnUse' }, ...stopNodes)
    }
  }

  return null
}

function createImagePattern(
  fill: Fill,
  node: SceneNode,
  ctx: SVGExportContext
): { id: string; node: SVGNode } | null {
  if (!fill.imageHash) return null
  const original = ctx.graph.images.get(fill.imageHash)
  if (!original) return null
  const data =
    hasAdjustments(fill.adjustments) && ctx.imageAdjust
      ? (ctx.imageAdjust(original, fill.adjustments) ?? original)
      : original

  const id = nextDefId(ctx, 'img')
  const base64 = fromUint8Array(data)
  const mime = imageMimeType(data)

  return {
    id,
    node: svg(
      'pattern',
      {
        id,
        patternUnits: 'objectBoundingBox',
        // The image fills the layer's box once. A tile twice as large keeps the next one out of
        // the box, which a PDF reader rounding the tile's edge to its pixels would otherwise
        // show as a hairline of the image's first row or column along the far edge.
        width: 2,
        height: 2
      },
      svg('image', {
        href: `data:${mime};base64,${base64}`,
        width: node.width,
        height: node.height,
        preserveAspectRatio: fill.imageScaleMode === 'FIT' ? 'xMidYMid meet' : 'xMidYMid slice'
      })
    )
  }
}

export function createFilterDef(
  effects: Effect[],
  ctx: SVGExportContext
): { id: string; node: SVGNode } | null {
  const visible = effects.filter((e) => e.visible)
  if (visible.length === 0) return null

  const id = nextDefId(ctx, 'fx')
  const primitives: SVGNode[] = []

  for (const effect of visible) {
    if (effect.type === 'DROP_SHADOW') {
      const stdDev = round(effect.radius / 2)
      primitives.push(
        svg('feDropShadow', {
          dx: round(effect.offset.x),
          dy: round(effect.offset.y),
          stdDeviation: stdDev,
          'flood-color': formatColor(effect.color, 1, ctx.colorSpace),
          'flood-opacity': round(effect.color.a)
        })
      )
    } else if (effect.type === 'INNER_SHADOW') {
      const sid = `${id}_is`
      const stdDev = round(effect.radius / 2)
      primitives.push(
        svg('feGaussianBlur', { in: 'SourceAlpha', stdDeviation: stdDev, result: `${sid}_blur` }),
        svg('feOffset', {
          dx: round(effect.offset.x),
          dy: round(effect.offset.y),
          result: `${sid}_off`
        }),
        svg('feComposite', {
          in: 'SourceAlpha',
          in2: `${sid}_off`,
          operator: 'out',
          result: `${sid}_inv`
        }),
        svg('feFlood', {
          'flood-color': formatColor(effect.color, 1, ctx.colorSpace),
          'flood-opacity': round(effect.color.a)
        }),
        svg('feComposite', { in2: `${sid}_inv`, operator: 'in', result: `${sid}_shadow` }),
        svg('feComposite', {
          in: `${sid}_shadow`,
          in2: 'SourceGraphic',
          operator: 'over'
        })
      )
    } else {
      const stdDev = round(effect.radius / 2)
      primitives.push(svg('feGaussianBlur', { stdDeviation: stdDev }))
    }
  }

  if (primitives.length === 0) return null

  return {
    id,
    node: svg('filter', { id }, ...primitives)
  }
}

/**
 * A pattern fill as an SVG pattern in the layer's space, tiled as the canvas tiles it: the source
 * layer scaled and spaced, every other row or column shifted for a brick tiling, and the whole
 * moved by the offset and turned about the layer's middle.
 */
function createPatternDef(
  fill: Fill,
  node: SceneNode,
  ctx: SVGExportContext
): { id: string; node: SVGNode } | null {
  const sourceId = fill.sourceNodeId
  if (!sourceId || !ctx.renderPatternTile || sourceId === node.id) return null
  const source = resolvePatternSource(ctx.graph, sourceId)
  const sources = (ctx.patternSources ??= new Set())
  if (!source || source.width <= 0 || source.height <= 0 || sources.has(source.id)) return null
  sources.add(source.id)
  let tile: SVGNode | null
  try {
    tile = ctx.renderPatternTile(source)
  } finally {
    sources.delete(source.id)
  }
  if (!tile) return null
  const layout = patternTileLayout(source, fill)
  const size = { x: source.width * layout.scale, y: source.height * layout.scale }
  const copies = layout.positions
    .flatMap((position) => wrappedPositions(position, size, layout.rect))
    .map((position) =>
      svg(
        'g',
        {
          transform: `translate(${round(position.x)}, ${round(position.y)}) scale(${round(layout.scale, 4)})`
        },
        tile
      )
    )
  const offset = fill.patternOffset ?? { x: 0, y: 0 }
  const degrees = fill.patternRotation ?? 0
  const placement = [
    ...(degrees
      ? [`rotate(${round(degrees)}, ${round(node.width / 2)}, ${round(node.height / 2)})`]
      : []),
    ...(offset.x || offset.y ? [`translate(${round(offset.x)}, ${round(offset.y)})`] : [])
  ]
  const id = nextDefId(ctx, 'pattern')
  return {
    id,
    node: svg(
      'pattern',
      {
        id,
        patternUnits: 'userSpaceOnUse',
        width: round(layout.rect.width),
        height: round(layout.rect.height),
        ...(placement.length > 0 ? { patternTransform: placement.join(' ') } : {})
      },
      ...copies
    )
  }
}

export function resolveFill(fill: Fill, node: SceneNode, ctx: SVGExportContext): string | null {
  if (!fill.visible) return null

  if (fill.type === 'SOLID') {
    return formatSolidColor(fill.color, fill.opacity, ctx.colorSpace)
  }

  if (fill.type.startsWith('GRADIENT')) {
    const grad = createGradientDef(fill, node, ctx)
    if (grad) {
      ctx.defs.push(grad.node)
      return `url(#${grad.id})`
    }
  }

  if (fill.type === 'IMAGE') {
    const pattern = createImagePattern(fill, node, ctx)
    if (pattern) {
      ctx.defs.push(pattern.node)
      return `url(#${pattern.id})`
    }
  }

  if (fill.type === 'PATTERN') {
    const pattern = createPatternDef(fill, node, ctx)
    if (pattern) {
      ctx.defs.push(pattern.node)
      return `url(#${pattern.id})`
    }
  }

  return null
}

/** The paints SVG can draw, each with its fill attribute: a stroke goes on the last of them. */
export function drawnFills(
  fills: readonly Fill[],
  node: SceneNode,
  ctx: SVGExportContext
): Array<{ fill: Fill; paint: string }> {
  return fills.flatMap((fill) => {
    const paint = resolveFill(fill, node, ctx)
    return paint ? [{ fill, paint }] : []
  })
}

export const SVG_STROKE_CAP: Record<string, string> = {
  NONE: 'butt',
  ROUND: 'round',
  SQUARE: 'square'
}

export const SVG_STROKE_JOIN: Record<string, string> = {
  MITER: 'miter',
  ROUND: 'round',
  BEVEL: 'bevel'
}

export const SVG_BLEND_MODE: Record<string, string> = {
  NORMAL: 'normal',
  DARKEN: 'darken',
  MULTIPLY: 'multiply',
  COLOR_BURN: 'color-burn',
  LIGHTEN: 'lighten',
  LINEAR_BURN: 'plus-darker',
  SCREEN: 'screen',
  LINEAR_DODGE: 'plus-lighter',
  COLOR_DODGE: 'color-dodge',
  OVERLAY: 'overlay',
  SOFT_LIGHT: 'soft-light',
  HARD_LIGHT: 'hard-light',
  DIFFERENCE: 'difference',
  EXCLUSION: 'exclusion',
  HUE: 'hue',
  SATURATION: 'saturation',
  COLOR: 'color',
  LUMINOSITY: 'luminosity'
}
