import type { Effect, Fill, SceneGraph, SceneNode, Stroke } from '@lawha/scene-graph'
import { colorToHex8 } from '@lawha/scene-graph/color'
import { getNodeLocalMatrix } from '@lawha/scene-graph/coordinate'
import { applyGradientTransform, invertGradientTransform } from '@lawha/scene-graph/gradient'
import type { Vector } from '@lawha/scene-graph/primitives'
import { lineHeightPixels, textLengthPixels } from '@lawha/scene-graph/text'
import { vectorNetworkToSVGPaths } from '@lawha/scene-graph/vector-network'

import type {
  PenDocument,
  PenEffect,
  PenGradientPaint,
  PenImagePaint,
  PenNode,
  PenPaint
} from './schema'

/** The pen.dev schema version the writer produces, the one the reader is measured against. */
export const PEN_WRITE_VERSION = '2.21'

/** Options for writing a document as `.pen`. */
export interface PenWriteOptions {
  /** The page written; the first page otherwise. A `.pen` document holds one page. */
  pageId?: string
  /**
   * The URL an image paint names its image by, such as a data URL; images are left out without
   * it. `bytes` are the image file as the graph stores it.
   */
  imageURL?(hash: string, bytes: Uint8Array): string | undefined
}

/** What the written document could not keep, for front ends to report. */
export interface PenWriteLoss {
  code: 'pages' | 'instances' | 'variables' | 'unsupported-layer'
  count: number
}

export interface PenWriteResult {
  document: PenDocument
  json: string
  losses: PenWriteLoss[]
}

const BLEND_NAMES: Partial<Record<string, string>> = {
  DARKEN: 'darken',
  MULTIPLY: 'multiply',
  COLOR_BURN: 'colorBurn',
  LIGHTEN: 'light',
  SCREEN: 'screen',
  COLOR_DODGE: 'colorDodge',
  OVERLAY: 'overlay',
  SOFT_LIGHT: 'softLight',
  HARD_LIGHT: 'hardLight',
  DIFFERENCE: 'difference',
  EXCLUSION: 'exclusion',
  HUE: 'hue',
  SATURATION: 'saturation',
  COLOR: 'color',
  LUMINOSITY: 'luminosity'
}

const JUSTIFY: Record<string, string> = {
  MIN: 'start',
  CENTER: 'center',
  MAX: 'end',
  SPACE_BETWEEN: 'space_between'
}
const ALIGN: Record<string, string> = { MIN: 'start', CENTER: 'center', MAX: 'end' }
const TEXT_ALIGN: Record<string, string> = {
  LEFT: 'left',
  CENTER: 'center',
  RIGHT: 'right',
  JUSTIFIED: 'justify'
}
const TEXT_ALIGN_VERTICAL: Record<string, string> = {
  TOP: 'top',
  CENTER: 'middle',
  BOTTOM: 'bottom'
}
const TEXT_GROWTH: Record<string, string> = {
  WIDTH_AND_HEIGHT: 'auto',
  HEIGHT: 'fixed-width',
  NONE: 'fixed-width-height',
  TRUNCATE: 'fixed-width-height'
}
const STROKE_ALIGN: Record<string, string> = {
  INSIDE: 'inside',
  CENTER: 'center',
  OUTSIDE: 'outside'
}
const CAPS: Partial<Record<string, string>> = { NONE: 'butt', ROUND: 'round', SQUARE: 'square' }
const JOINS: Partial<Record<string, string>> = { MITER: 'miter', BEVEL: 'bevel', ROUND: 'round' }

const IMAGE_MODES: Partial<Record<string, string>> = { FILL: 'cover', FIT: 'contain' }

const round = (value: number) => Math.round(value * 1000) / 1000

interface WriteContext {
  graph: SceneGraph
  options: PenWriteOptions
  instances: number
  unsupported: number
  usedIds: Set<string>
}

/** A paint's colour; a solid paint's own opacity is its alpha, as the reader reads it back. */
function hex(color: Fill['color'], opacity = color.a): string {
  return colorToHex8(color, opacity)
}

function blend(mode: string | undefined): string | undefined {
  return mode ? BLEND_NAMES[mode] : undefined
}

/** Marks a paint or effect hidden, or blended, as pen.dev writes those only when set. */
function withState<T extends { enabled?: boolean | string; blendMode?: string }>(
  target: T,
  visible: boolean | undefined,
  blendMode?: string
): T {
  if (visible === false) target.enabled = false
  const mode = blend(blendMode)
  if (mode) target.blendMode = mode
  return target
}

/** The unit-square point a gradient's own coordinates put at `point`. */
function gradientAt(fill: Fill, point: Vector): Vector {
  const transform = fill.gradientTransform
  if (!transform) return point
  return applyGradientTransform(invertGradientTransform(transform), point)
}

const distance = (a: Vector, b: Vector) => Math.hypot(b.x - a.x, b.y - a.y)

/** pen.dev places a gradient by its centre, size, and counter-clockwise turn in the unit square. */
function gradientPaint(fill: Fill): PenPaint | null {
  const kinds: Partial<Record<string, string>> = {
    GRADIENT_LINEAR: 'linear',
    GRADIENT_RADIAL: 'radial',
    GRADIENT_ANGULAR: 'angular',
    GRADIENT_DIAMOND: 'radial'
  }
  const gradientType = kinds[fill.type]
  if (!gradientType) return null
  let center: Vector
  let width: number
  let height: number
  let rotation: number
  if (gradientType === 'linear') {
    const start = gradientAt(fill, { x: 0, y: 0.5 })
    const end = gradientAt(fill, { x: 1, y: 0.5 })
    center = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }
    height = distance(start, end)
    width = height
    const up =
      height > 0
        ? { x: (end.x - start.x) / height, y: (end.y - start.y) / height }
        : { x: 0, y: -1 }
    rotation = (Math.atan2(-up.x, -up.y) * 180) / Math.PI
  } else {
    center = gradientAt(fill, { x: 0.5, y: 0.5 })
    const radiusX = gradientAt(fill, { x: 1, y: 0.5 })
    const radiusY = gradientAt(fill, { x: 0.5, y: 1 })
    if (gradientType === 'angular') {
      height = 2 * distance(center, radiusX)
      width = 2 * distance(center, radiusY)
      const up = { x: radiusX.x - center.x, y: radiusX.y - center.y }
      rotation = (Math.atan2(-up.x, -up.y) * 180) / Math.PI
    } else {
      width = 2 * distance(center, radiusX)
      height = 2 * distance(center, radiusY)
      rotation = (Math.atan2(-(radiusX.y - center.y), radiusX.x - center.x) * 180) / Math.PI
    }
  }
  const gradient: PenGradientPaint = {
    type: 'gradient',
    gradientType,
    opacity: round(fill.opacity ?? 1),
    center: { x: round(center.x), y: round(center.y) },
    size: { width: round(width), height: round(height) },
    rotation: round(rotation),
    colors: (fill.gradientStops ?? []).map((stop) => ({
      color: hex(stop.color),
      position: round(stop.position)
    }))
  }
  return withState(gradient, fill.visible, fill.blendMode)
}

function imagePaint(fill: Fill, context: WriteContext): PenPaint | null {
  const hash = fill.imageHash
  const bytes = hash ? context.graph.images.get(hash) : undefined
  const url = hash && bytes ? context.options.imageURL?.(hash, bytes) : undefined
  if (!url) return null
  const image: PenImagePaint = {
    type: 'image',
    url,
    mode: IMAGE_MODES[fill.imageScaleMode ?? 'FILL'] ?? 'stretch',
    opacity: round(fill.opacity ?? 1)
  }
  return withState(image, fill.visible)
}

function paint(fill: Fill, context: WriteContext): PenPaint | null {
  if (fill.type === 'SOLID') {
    const color = hex(fill.color, fill.opacity ?? 1)
    if (fill.visible !== false && !blend(fill.blendMode)) return color
    const solid: PenPaint = { type: 'color', color }
    return withState(solid, fill.visible, fill.blendMode)
  }
  if (fill.type === 'IMAGE') return imagePaint(fill, context)
  return gradientPaint(fill)
}

function paints(fills: readonly Fill[], context: WriteContext): PenPaint | PenPaint[] | undefined {
  const list = fills.flatMap((fill) => paint(fill, context) ?? [])
  if (list.length === 0) return undefined
  return list.length === 1 ? list[0] : list
}

function effect(item: Effect): PenEffect | null {
  if (item.type === 'LAYER_BLUR' || item.type === 'BACKGROUND_BLUR') {
    const blur: PenEffect = {
      type: item.type === 'LAYER_BLUR' ? 'blur' : 'background_blur',
      radius: round(item.radius)
    }
    return withState(blur, item.visible)
  }
  if (item.type !== 'DROP_SHADOW' && item.type !== 'INNER_SHADOW') return null
  const shadow: PenEffect = {
    type: 'shadow',
    shadowType: item.type === 'INNER_SHADOW' ? 'inner' : 'outer',
    offset: { x: round(item.offset.x), y: round(item.offset.y) },
    blur: round(item.radius),
    color: hex(item.color)
  }
  if (item.spread) shadow.spread = round(item.spread)
  return withState(shadow, item.visible, item.blendMode)
}

function strokeFields(node: SceneNode, context: WriteContext): Partial<PenNode> {
  const strokes: readonly Stroke[] = node.strokes
  const visible = strokes.filter((stroke) => stroke.weight > 0 || node.independentStrokeWeights)
  const first = visible[0]
  if (!first) return {}
  const fill = paints(visible, context)
  if (fill === undefined) return {}
  const fields: Partial<PenNode> = {
    stroke: fill,
    strokeWidth: node.independentStrokeWeights
      ? {
          top: node.borderTopWeight,
          right: node.borderRightWeight,
          bottom: node.borderBottomWeight,
          left: node.borderLeftWeight
        }
      : round(first.weight),
    strokeAlignment: STROKE_ALIGN[first.align] ?? 'center'
  }
  const cap = CAPS[node.strokeCap ?? 'NONE']
  const join = JOINS[node.strokeJoin ?? 'MITER']
  if (cap && cap !== 'butt') fields.strokeLinecap = cap
  if (join && join !== 'miter') fields.strokeLinejoin = join
  return fields
}

/** How a layer sizes on one axis, as pen.dev writes it: a number, or how it follows its layout. */
function axisSize(node: SceneNode, parent: SceneNode | undefined, axis: 'width' | 'height') {
  const value = round(node[axis])
  const horizontal = axis === 'width'
  const inFlow = !!parent && parent.layoutMode !== 'NONE' && node.layoutPositioning !== 'ABSOLUTE'
  if (inFlow && parent) {
    const primary = (parent.layoutMode === 'HORIZONTAL') === horizontal
    if (primary ? node.layoutGrow > 0 : node.layoutAlignSelf === 'STRETCH') return 'fill_container'
  }
  if (node.layoutMode !== 'NONE') {
    const primary = (node.layoutMode === 'HORIZONTAL') === horizontal
    const sizing = primary ? node.primaryAxisSizing : node.counterAxisSizing
    if (sizing === 'HUG') return `fit_content(${value})`
  }
  return value
}

function cornerRadius(node: SceneNode): PenNode['cornerRadius'] {
  if (node.independentCorners) {
    const corners = [
      node.topLeftRadius,
      node.topRightRadius,
      node.bottomRightRadius,
      node.bottomLeftRadius
    ].map(round)
    return corners.some((corner) => corner > 0) ? corners : undefined
  }
  return node.cornerRadius > 0 ? round(node.cornerRadius) : undefined
}

function padding(node: SceneNode): PenNode['padding'] {
  const sides = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map(
    round
  )
  if (sides.every((side) => side === 0)) return undefined
  if (sides.every((side) => side === sides[0])) return sides[0]
  return [sides[0], sides[1], sides[2], sides[3]]
}

function textFields(node: SceneNode): Partial<PenNode> {
  const fields: Partial<PenNode> = {
    content: node.text,
    fontFamily: node.fontFamily,
    fontSize: round(node.fontSize),
    fontWeight: node.fontWeight,
    textGrowth: TEXT_GROWTH[node.textAutoResize] ?? 'auto',
    textAlign: TEXT_ALIGN[node.textAlignHorizontal] ?? 'left',
    textAlignVertical: TEXT_ALIGN_VERTICAL[node.textAlignVertical] ?? 'top'
  }
  if (node.italic) fields.fontStyle = 'italic'
  const lineHeight = lineHeightPixels(node.lineHeight, node.fontSize)
  if (lineHeight !== null && node.fontSize > 0)
    fields.lineHeight = round(lineHeight / node.fontSize)
  const letterSpacing = textLengthPixels(node.letterSpacing, node.fontSize)
  if (letterSpacing !== 0) fields.letterSpacing = round(letterSpacing)
  return fields
}

/** pen.dev places a layer by its corner, turned counter-clockwise and then mirrored. */
function placement(node: SceneNode): Partial<PenNode> {
  const matrix = getNodeLocalMatrix(node)
  const fields: Partial<PenNode> = { x: round(matrix[2]), y: round(matrix[5]) }
  if (node.rotation) fields.rotation = round(-node.rotation)
  if (node.flipX) fields.flipX = true
  if (node.flipY) fields.flipY = true
  return fields
}

function penType(node: SceneNode): string | null {
  switch (node.type) {
    case 'FRAME':
    case 'COMPONENT':
    case 'COMPONENT_SET':
    case 'INSTANCE':
    case 'SECTION':
      return 'frame'
    case 'GROUP':
      return 'group'
    case 'RECTANGLE':
    case 'ROUNDED_RECTANGLE':
      return 'rectangle'
    case 'ELLIPSE':
      return 'ellipse'
    case 'POLYGON':
      return 'polygon'
    case 'TEXT':
      return 'text'
    default:
      return node.vectorNetwork ? 'path' : null
  }
}

function uniqueId(node: SceneNode, context: WriteContext): string {
  // pen.dev IDs name nodes inside a document, and its paths join them with slashes.
  let id = node.id.replaceAll('/', '_').replaceAll(':', '_')
  while (context.usedIds.has(id)) id = `${id}_`
  context.usedIds.add(id)
  return id
}

function ellipseFields(node: SceneNode): Partial<PenNode> {
  const arc = node.arcData
  if (!arc) return {}
  const DEGREES = 180 / Math.PI
  const start = -arc.startingAngle * DEGREES
  const sweep = -(arc.endingAngle - arc.startingAngle) * DEGREES
  const full = Math.abs(Math.abs(sweep) - 360) < 1e-6 || sweep === 0
  const fields: Partial<PenNode> = {}
  if (arc.innerRadius > 0) fields.innerRadius = round(arc.innerRadius)
  if (!full) {
    fields.startAngle = round(start)
    fields.sweepAngle = round(sweep)
  }
  return fields
}

function pathFields(node: SceneNode): Partial<PenNode> {
  const network = node.vectorNetwork
  if (!network) return {}
  const geometry = vectorNetworkToSVGPaths(network, 3).join(' ')
  const evenOdd = network.regions.some((region) => region.windingRule === 'EVENODD')
  const fields: Partial<PenNode> = {
    geometry,
    viewBox: [0, 0, round(node.width), round(node.height)]
  }
  if (evenOdd) fields.fillRule = 'evenodd'
  return fields
}

// eslint-disable-next-line complexity -- one field per pen.dev property, as the reader maps them
function writeNode(
  node: SceneNode,
  parent: SceneNode | undefined,
  context: WriteContext
): PenNode | null {
  const type = penType(node)
  if (!type) {
    context.unsupported += 1
    return null
  }
  if (node.type === 'INSTANCE') context.instances += 1
  const pen: PenNode = { type, id: uniqueId(node, context), name: node.name }
  const inFlow = !!parent && parent.layoutMode !== 'NONE' && node.layoutPositioning !== 'ABSOLUTE'
  if (!inFlow) Object.assign(pen, placement(node))
  else if (node.rotation || node.flipX || node.flipY) {
    const { x: _x, y: _y, ...turn } = placement(node)
    Object.assign(pen, turn)
  }
  if (node.layoutPositioning === 'ABSOLUTE' && parent && parent.layoutMode !== 'NONE')
    pen.layoutPosition = 'absolute'
  if (type !== 'group') {
    pen.width = axisSize(node, parent, 'width')
    pen.height = axisSize(node, parent, 'height')
  }
  if (type === 'text' && node.textAutoResize === 'WIDTH_AND_HEIGHT' && !inFlow) {
    delete pen.width
    delete pen.height
  }
  if (!node.visible) pen.enabled = false
  if (node.opacity < 1) pen.opacity = round(node.opacity)
  if (node.type === 'COMPONENT') pen.reusable = true

  const fill = paints(node.fills, context)
  if (fill !== undefined) pen.fill = fill
  if (type !== 'group') Object.assign(pen, strokeFields(node, context))
  const effects = node.effects.flatMap((item) => effect(item) ?? [])
  if (effects.length > 0) pen.effect = effects.length === 1 ? effects[0] : effects
  if (type === 'frame' || type === 'rectangle') {
    const radius = cornerRadius(node)
    if (radius !== undefined) pen.cornerRadius = radius
  }

  if (type === 'frame') {
    pen.clip = node.clipsContent
    if (node.layoutMode === 'NONE') pen.layout = 'none'
    else {
      pen.layout = node.layoutMode === 'VERTICAL' ? 'vertical' : 'horizontal'
      if (node.itemSpacing) pen.gap = round(node.itemSpacing)
      const pad = padding(node)
      if (pad !== undefined) pen.padding = pad
      pen.justifyContent = JUSTIFY[node.primaryAxisAlign] ?? 'start'
      pen.alignItems = ALIGN[node.counterAxisAlign] ?? 'start'
      if (node.strokesIncludedInLayout) pen.layoutIncludeStroke = true
    }
  }
  if (type === 'ellipse') Object.assign(pen, ellipseFields(node))
  if (type === 'polygon') pen.polygonCount = node.pointCount
  if (type === 'path') Object.assign(pen, pathFields(node))
  if (type === 'text') Object.assign(pen, textFields(node))

  if (type === 'frame' || type === 'group') {
    const children = context.graph
      .getChildren(node.id)
      .flatMap((child) => writeNode(child, node, context) ?? [])
    if (children.length > 0) pen.children = children
  }
  return pen
}

/**
 * Writes a page of the graph as a pen.dev document. Values bound to variables are written as they
 * resolve, instances as plain copies of what they show, and layers pen.dev has no node for, such
 * as stickies and connectors, are left out; `losses` counts each.
 */
export function writePenDocument(graph: SceneGraph, options: PenWriteOptions = {}): PenWriteResult {
  const pages = graph.getPages()
  const page = (options.pageId ? graph.getNode(options.pageId) : undefined) ?? pages[0]
  const context: WriteContext = { graph, options, instances: 0, unsupported: 0, usedIds: new Set() }
  const children = page
    ? graph.getChildren(page.id).flatMap((child) => writeNode(child, undefined, context) ?? [])
    : []
  const document: PenDocument = { version: PEN_WRITE_VERSION, children }
  const losses: PenWriteLoss[] = []
  if (pages.length > 1) losses.push({ code: 'pages', count: pages.length - 1 })
  if (context.instances > 0) losses.push({ code: 'instances', count: context.instances })
  const variables = graph.variables.size
  if (variables > 0) losses.push({ code: 'variables', count: variables })
  if (context.unsupported > 0)
    losses.push({ code: 'unsupported-layer', count: context.unsupported })
  return { document, json: `${JSON.stringify(document, null, 2)}\n`, losses }
}
