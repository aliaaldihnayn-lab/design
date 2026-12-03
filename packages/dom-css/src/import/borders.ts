import type { SceneNode, Stroke } from '@lawha/scene-graph'
import { parseCSSNumber } from '@lawha/scene-graph/css'

import type { DesignStyleDeclaration } from '../types'
import { pickStyle } from './css-values'

export const BORDER_SIDES = ['top', 'right', 'bottom', 'left'] as const
export type BorderSide = (typeof BORDER_SIDES)[number]
/** CSS's keyword widths, in pixels as browsers draw them. */
const BORDER_WIDTH_KEYWORDS = new Map([
  ['thin', 1],
  ['medium', 3],
  ['thick', 5]
])

function borderSideStyle(style: DesignStyleDeclaration, side: BorderSide): string | undefined {
  return (
    pickStyle(style, `border-${side}-style`) ?? pickStyle(style, 'border-style')
  )?.toLowerCase()
}

function borderWidthValue(value: string | undefined): number | null {
  if (value === undefined) return null
  return parseCSSNumber(value) ?? BORDER_WIDTH_KEYWORDS.get(value.trim().toLowerCase()) ?? null
}

/**
 * How wide each side's border draws. A side whose style is `none` or `hidden` draws none, and so
 * does a side with no style when another side sets one, as CSS has it; styles given nowhere at
 * all, as in a hand-made style declaration, leave every side with its width.
 */
export function borderSideWeights(
  style: DesignStyleDeclaration,
  fallback: number
): Record<BorderSide, number> {
  const styled = BORDER_SIDES.some((side) => borderSideStyle(style, side) !== undefined)
  const weight = (side: BorderSide) => {
    const sideStyle = borderSideStyle(style, side)
    if (sideStyle === 'none' || sideStyle === 'hidden' || (styled && sideStyle === undefined))
      return 0
    return (
      borderWidthValue(pickStyle(style, `border-${side}-width`)) ??
      borderWidthValue(pickStyle(style, 'border-width')) ??
      (styled ? (BORDER_WIDTH_KEYWORDS.get('medium') ?? 3) : fallback)
    )
  }
  return {
    top: weight('top'),
    right: weight('right'),
    bottom: weight('bottom'),
    left: weight('left')
  }
}

/**
 * The color of the first side that draws, else the color all sides share, else the text color,
 * which CSS draws a border in when it names none.
 */
export function firstStrokeColor(
  style: DesignStyleDeclaration,
  weights: Record<BorderSide, number>
) {
  for (const side of BORDER_SIDES) {
    if (weights[side] <= 0) continue
    const color = pickStyle(style, `border-${side}-color`)
    if (color) return color
  }
  return pickStyle(style, 'border-color') ?? pickStyle(style, 'color')
}

export function setBorderWeights(
  node: SceneNode,
  weights: Record<BorderSide, number>,
  stroke: Stroke
): void {
  node.borderTopWeight = weights.top
  node.borderRightWeight = weights.right
  node.borderBottomWeight = weights.bottom
  node.borderLeftWeight = weights.left
  node.independentStrokeWeights = BORDER_SIDES.some((side) => weights[side] !== stroke.weight)
}
