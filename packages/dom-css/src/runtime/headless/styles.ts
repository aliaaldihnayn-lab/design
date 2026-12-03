import { directionFromAttribute } from '#dom-css/import/direction'
import type {
  DesignDocument,
  DesignElement,
  DesignNode,
  DesignStyleDeclaration
} from '#dom-css/types'
import {
  parse,
  type CSSGroupingRuleLike,
  type CSSStyleDeclarationLike,
  type CSSStyleRuleLike
} from '@acemir/cssom'

import { tryParseColor } from '@lawha/scene-graph/color'
import { parseCSSNumber, splitCSSValue } from '@lawha/scene-graph/css'

interface HeadlessCSSRule {
  selector: string
  specificity: number
  order: number
  style: DesignStyleDeclaration
}

interface ParsedHeadlessCSS {
  rules: HeadlessCSSRule[]
  customProperties: DesignStyleDeclaration
}

interface AncestorContext {
  element: DesignElement
  parent: AncestorContext | null
}

/** The properties CSS inherits that the import reads. */
const INHERITED_PROPERTIES = new Set([
  'color',
  'direction',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'letter-spacing',
  'line-height',
  'text-align',
  'text-transform',
  'white-space'
])

/**
 * What a browser's default stylesheet sets that the import reads and no inheritance gives, read
 * before the document's own rules so that any of them wins.
 */
const USER_AGENT_CSS = 'h1, h2, h3, h4, h5, h6, th { font-weight: 700 }'

/** Selectors of the page's root boxes, which the parsed content sits inside without. */
const ROOT_SELECTORS = new Set(['html', 'body', ':root'])

function styleToRecord(
  style: CSSStyleDeclarationLike,
  customProperties: DesignStyleDeclaration = {}
): DesignStyleDeclaration {
  const result: DesignStyleDeclaration = {}
  for (const property of Array.from({ length: style.length }, (_, index) => style[index])) {
    const value = resolveCSSValue(style.getPropertyValue(property), customProperties)
    if (property && value) result[property] = value
  }
  return expandStyleShorthands(result)
}

function isStyleRule(rule: unknown): rule is CSSStyleRuleLike {
  return (
    typeof rule === 'object' &&
    rule !== null &&
    'selectorText' in rule &&
    'style' in rule &&
    typeof rule.selectorText === 'string'
  )
}

function isGroupingRule(rule: unknown): rule is CSSGroupingRuleLike {
  return (
    typeof rule === 'object' && rule !== null && 'cssRules' in rule && Array.isArray(rule.cssRules)
  )
}

function collectStyleRules(rules: unknown[]): CSSStyleRuleLike[] {
  return rules.flatMap((rule) => {
    if (isStyleRule(rule)) return [rule]
    if (isGroupingRule(rule)) return collectStyleRules(rule.cssRules)
    return []
  })
}

function parseRules(cssText: string): ParsedHeadlessCSS {
  let order = 0
  const sheet = parse(cssText)
  const styleRules = collectStyleRules(sheet.cssRules)
  const customProperties = collectCustomProperties(styleRules)
  const rules = styleRules.flatMap((rule) => {
    const style = styleToRecord(rule.style, customProperties)
    return rule.selectorText
      .split(',')
      .map((selector) => selector.trim())
      .filter((selector) => selector.length > 0)
      .map((selector) => ({
        selector,
        specificity: selectorSpecificity(selector),
        order: order++,
        style
      }))
  })
  return { rules, customProperties }
}

function collectCustomProperties(rules: CSSStyleRuleLike[]): DesignStyleDeclaration {
  const customProperties: DesignStyleDeclaration = {}
  for (const rule of rules) {
    if (!rule.selectorText.split(',').some((selector) => selector.trim() === ':root')) continue
    Object.assign(customProperties, styleToRecord(rule.style))
  }
  return customProperties
}

function resolveCSSValue(value: string, customProperties: DesignStyleDeclaration): string {
  const withVariables = value.replaceAll(/var\((--[\w-]+)(?:,[^)]+)?\)/g, (_, name: string) => {
    return customProperties[name] ?? ''
  })
  return resolveSimpleCalc(withVariables)
}

function resolveSimpleCalc(value: string): string {
  const calc = value.match(/^calc\(([-\d.]+)(rem|px)?\s*\*\s*([-\d.]+)\)$/)
  if (!calc?.[1] || !calc[3]) return value

  const base = Number.parseFloat(calc[1])
  const multiplier = Number.parseFloat(calc[3])
  const unit = calc.at(2) ?? 'px'
  if (!Number.isFinite(base) || !Number.isFinite(multiplier)) return value
  return `${unit === 'rem' ? base * multiplier * 16 : base * multiplier}px`
}

const BORDER_STYLES = new Set([
  'none',
  'hidden',
  'dotted',
  'dashed',
  'solid',
  'double',
  'groove',
  'ridge',
  'inset',
  'outset'
])

/**
 * Shorthands as the longhands they set, in declaration order, so a later declaration wins over
 * an earlier one whether it is a shorthand, a logical side, or a single side, as in CSS.
 */
function expandStyleShorthands(style: DesignStyleDeclaration): DesignStyleDeclaration {
  const result: DesignStyleDeclaration = {}
  for (const [property, value] of Object.entries(style)) {
    result[property] = value
    Object.assign(result, longhandsOf(property, value))
  }
  return result
}

function longhandsOf(property: string, value: string): DesignStyleDeclaration {
  if (property === 'margin' || property === 'padding') return boxSides(property, value)
  const logical = /^(margin|padding)-(inline|block)$/u.exec(property)
  if (logical) return logicalSides(property, value, logical[2] === 'inline')
  if (property === 'border') return borderLonghands(value, BORDER_SIDES)
  const side = /^border-(top|right|bottom|left|inline|block)$/u.exec(property)
  if (side) return borderLonghands(value, borderSidesOf(side[1]))
  const sided = /^border-(width|style|color)$/u.exec(property)
  if (sided) return borderSideValues(sided[1], value)
  if (property === 'background') {
    const color = splitCSSValue(value).find(isColor)
    return color ? { 'background-color': color } : {}
  }
  return {}
}

function boxSides(property: string, value: string): DesignStyleDeclaration {
  const [top, right = top, bottom = top, left = right] = splitCSSValue(value)
  if (!top || !right || !bottom || !left) return {}
  return {
    [`${property}-top`]: top,
    [`${property}-right`]: right,
    [`${property}-bottom`]: bottom,
    [`${property}-left`]: left
  }
}

/** `padding-inline` and `padding-block` as the sides they set in left-to-right, horizontal text. */
function logicalSides(property: string, value: string, inline: boolean): DesignStyleDeclaration {
  const box = property.slice(0, property.lastIndexOf('-'))
  const [first, second = first] = splitCSSValue(value)
  if (!first || !second) return {}
  const [start, end] = inline ? ['left', 'right'] : ['top', 'bottom']
  return { [`${box}-${start}`]: first, [`${box}-${end}`]: second }
}

const BORDER_SIDES = ['top', 'right', 'bottom', 'left'] as const
type BorderSide = (typeof BORDER_SIDES)[number]

/** The physical sides a border shorthand sets, logical ones as in left-to-right, horizontal text. */
function borderSidesOf(name: string): readonly BorderSide[] {
  if (name === 'inline') return ['left', 'right']
  if (name === 'block') return ['top', 'bottom']
  return BORDER_SIDES.filter((side) => side === name)
}

/**
 * `border` or a side's `border-top` as the width, style, and color of each side it sets, which
 * CSS resets to their initial values when the shorthand leaves them out; `border` also keeps the
 * all-sides longhands it sets.
 */
function borderLonghands(value: string, sides: readonly BorderSide[]): DesignStyleDeclaration {
  const parts = splitCSSValue(value)
  const color = parts.find(isColor)
  const style = parts.find((part) => BORDER_STYLES.has(part.toLowerCase()))?.toLowerCase()
  const width = parts.find((part) => part !== style && part !== color && isBorderWidth(part))
  const longhands: DesignStyleDeclaration = {}
  if (sides.length === BORDER_SIDES.length) {
    if (color) longhands['border-color'] = color
    if (width) longhands['border-width'] = width
    if (style) longhands['border-style'] = style
  }
  for (const side of sides) {
    longhands[`border-${side}-width`] = width ?? 'medium'
    longhands[`border-${side}-style`] = style ?? 'none'
    if (color) longhands[`border-${side}-color`] = color
  }
  return longhands
}

function isBorderWidth(value: string): boolean {
  return parseCSSNumber(value) !== null || ['thin', 'medium', 'thick'].includes(value.toLowerCase())
}

/** `border-width`, `border-style`, or `border-color` with one to four values, as each side's. */
function borderSideValues(field: string, value: string): DesignStyleDeclaration {
  const [top, right = top, bottom = top, left = right] = splitCSSValue(value)
  if (!top || !right || !bottom || !left) return {}
  const values: Record<BorderSide, string> = { top, right, bottom, left }
  return Object.fromEntries(
    BORDER_SIDES.map((side) => [`border-${side}-${field}`, values[side]] as const)
  )
}

/** Any CSS color, including `transparent`, which a shorthand may set on purpose. */
function isColor(value: string): boolean {
  return tryParseColor(value) !== null
}

function classList(element: DesignElement): Set<string> {
  const className = 'class' in element.attrs ? element.attrs.class : ''
  return new Set(className.split(/\s+/).filter((name) => name.length > 0))
}

function elementId(element: DesignElement): string | undefined {
  return 'id' in element.attrs ? element.attrs.id : undefined
}

function selectorSpecificity(selector: string): number {
  const idCount = selector.match(/#[\w-]+/g)?.length ?? 0
  const classCount = selector.match(/\.[\w-]+/g)?.length ?? 0
  // A tag counts once per compound; the universal selector, alone or as in `*.card`, counts zero.
  const tagCount = selector.split(/[\s>]+/).filter((part) => /^[a-z]/iu.test(part)).length
  return idCount * 100 + classCount * 10 + tagCount
}

function matchesSimpleSelector(element: DesignElement, selector: string): boolean {
  if (selector.includes(':') || selector.includes('[')) return false

  const idMatch = selector.match(/#([\w-]+)/)
  if (idMatch?.[1] && elementId(element) !== idMatch[1]) return false

  const classes = selector.match(/\.[\w-]+/g) ?? []
  const elementClasses = classList(element)
  if (!classes.every((name) => elementClasses.has(name.slice(1)))) return false

  const tag = selector.replace(/#[\w-]+/g, '').replace(/\.[\w-]+/g, '')
  // The universal selector, as Tailwind's preflight uses for `box-sizing`, matches any element.
  return tag.length === 0 || tag === '*' || element.tagName.toLowerCase() === tag.toLowerCase()
}

function matchesSelector(
  element: DesignElement,
  selector: string,
  parent: AncestorContext | null
): boolean {
  const childParts = selector.split('>').map((part) => part.trim())
  if (childParts.length > 1) return matchesChildSelector(element, childParts, parent)

  const descendantParts = selector.split(/\s+/).filter((part) => part.length > 0)
  if (descendantParts.length > 1) return matchesDescendantSelector(element, descendantParts, parent)

  return matchesSimpleSelector(element, selector)
}

function matchesSelectorParts(
  element: DesignElement,
  parts: string[],
  parent: AncestorContext | null,
  directParentOnly: boolean
): boolean {
  const current = parts.at(-1)
  if (!current || !matchesSimpleSelector(element, current)) return false

  let ancestor = parent
  for (const selector of parts.slice(0, -1).reverse()) {
    if (!directParentOnly) {
      while (ancestor && !matchesSimpleSelector(ancestor.element, selector)) {
        ancestor = ancestor.parent
      }
    }
    if (!ancestor || !matchesSimpleSelector(ancestor.element, selector)) return false
    ancestor = ancestor.parent
  }
  return true
}

function matchesChildSelector(
  element: DesignElement,
  parts: string[],
  parent: AncestorContext | null
): boolean {
  return matchesSelectorParts(element, parts, parent, true)
}

function matchesDescendantSelector(
  element: DesignElement,
  parts: string[],
  parent: AncestorContext | null
): boolean {
  return matchesSelectorParts(element, parts, parent, false)
}

function applyComputedStyles(
  node: DesignNode,
  rules: HeadlessCSSRule[],
  parent: AncestorContext | null,
  inheritedStyle: DesignStyleDeclaration
): DesignNode {
  if (node.type === 'text') return node

  const computedStyle: DesignStyleDeclaration = pickInheritedStyle(inheritedStyle)
  // A `dir` attribute sets `direction` as a presentational hint, under any author rule.
  const dir = directionFromAttribute(node.attrs.dir)
  if (dir) computedStyle.direction = dir
  const matchingRules = rules
    .filter((rule) => matchesSelector(node, rule.selector, parent))
    .sort((left, right) => left.specificity - right.specificity || left.order - right.order)

  for (const rule of matchingRules) Object.assign(computedStyle, rule.style)
  Object.assign(computedStyle, expandStyleShorthands(node.inlineStyle ?? {}))

  const context = { element: node, parent }
  return {
    ...node,
    computedStyle: Object.keys(computedStyle).length > 0 ? computedStyle : undefined,
    children: node.children.map((child) =>
      applyComputedStyles(child, rules, context, computedStyle)
    )
  }
}

function pickInheritedStyle(style: DesignStyleDeclaration): DesignStyleDeclaration {
  const inherited: DesignStyleDeclaration = {}
  for (const property of INHERITED_PROPERTIES) {
    const value = style[property]
    if (value) inherited[property] = value
  }
  return inherited
}

/**
 * What the content inherits from `<html>` and `<body>`, which it is parsed without: their
 * direction, then the inherited properties of rules that select them, such as a page's font.
 */
function rootInheritedStyle(
  rules: HeadlessCSSRule[],
  document: DesignDocument
): DesignStyleDeclaration {
  const style: DesignStyleDeclaration = document.dir ? { direction: document.dir } : {}
  const rootRules = rules
    .filter((rule) => ROOT_SELECTORS.has(rule.selector.toLowerCase()))
    .sort((left, right) => left.specificity - right.specificity || left.order - right.order)
  for (const rule of rootRules) Object.assign(style, pickInheritedStyle(rule.style))
  return style
}

export function computeHeadlessStyles(document: DesignDocument, cssText = ''): DesignDocument {
  const stylesheetText = [document.stylesheets?.map((sheet) => sheet.cssText).join('\n'), cssText]
    .filter((text): text is string => !!text)
    .join('\n')
  const { rules } = parseRules(`${USER_AGENT_CSS}\n${stylesheetText}`)
  const rootStyle = rootInheritedStyle(rules, document)

  return {
    ...document,
    children: document.children.map((child) => applyComputedStyles(child, rules, null, rootStyle))
  }
}
