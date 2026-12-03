import type { SceneGraph } from '@lawha/scene-graph'
import { colorToHex } from '@lawha/scene-graph/color'
import type { Color } from '@lawha/scene-graph/primitives'

import type { FigmaAPI } from '#core/figma-api'
import { LawhaAPI } from '#core/lawha-api'

import type { Use } from './extract'
import type { Plan } from './plan'
import { darkColor, ensureThemeModes } from './themes'

type VariableType = 'COLOR' | 'FLOAT' | 'STRING'
type Value = Color | number | string

export interface BuildOptions {
  collection: string
  /** Bind the variables to the layers that use each value. */
  apply: boolean
  /** Also bind near-duplicate colours, snapping them to their token. */
  normalize: boolean
  /** Give the collection Light and Dark modes, with a dark value for every colour. */
  darkMode?: boolean
}

export interface BuiltToken {
  name: string
  type: VariableType
  value: string | number
  id: string
  uses: number
}

export interface BuildResult {
  collection: string
  created: number
  updated: number
  bound: number
  normalized: number
  /** Uses that could not take a variable (an instance override, say) and keep their value. */
  skipped: number
  tokens: BuiltToken[]
  inconsistencies: { token: string; variants: string[] }[]
  /** The Light and Dark mode ids, when the build added themes. */
  modes: { light: string; dark: string } | null
}

/** The named collection, created on first use; building again reuses it. */
function collectionFor(figma: FigmaAPI, name: string) {
  return (
    figma.variables.getLocalVariableCollections().find((c) => c.name === name) ??
    figma.variables.createVariableCollection(name)
  )
}

/** One use a build links to its variable, made later so a long build can link in steps. */
export interface DesignSystemBinding {
  use: Use
  variableId: string
  counter: 'bound' | 'normalized'
}

/** Builds the design system's variables and links every use at once. */
export function buildDesignSystem(figma: FigmaAPI, plan: Plan, options: BuildOptions): BuildResult {
  const { result, bindings } = defineDesignSystem(figma, plan, options)
  bindings.forEach(designSystemBinder(figma, result))
  return result
}

/**
 * Links one use to its variable, counting it in `result`; a use that cannot take a variable, or
 * whose layer has gone since the build began, keeps its value and counts as skipped.
 */
export function designSystemBinder(
  figma: FigmaAPI,
  result: BuildResult
): (binding: DesignSystemBinding) => void {
  const lawha = new LawhaAPI(figma)
  return ({ use, variableId, counter }) => {
    const variable = figma.variables.getVariableById(variableId)
    if (!variable || !figma.graph.getNode(use.node)) {
      result.skipped++
      return
    }
    try {
      lawha.bindVariable(use.node, use.field, variable)
      result[counter]++
    } catch {
      result.skipped++
    }
  }
}

/**
 * Creates or updates the design system's variables and lists the uses to link to them, which
 * `designSystemBinder` links.
 */
export function defineDesignSystem(
  figma: FigmaAPI,
  plan: Plan,
  options: BuildOptions
): { result: BuildResult; bindings: DesignSystemBinding[] } {
  const collection = collectionFor(figma, options.collection)
  const existing = new Map(
    figma.variables
      .getLocalVariables()
      .filter((v) => v.variableCollectionId === collection.id)
      .map((v) => [v.name, v])
  )
  const bindings: DesignSystemBinding[] = []
  const result: BuildResult = {
    collection: collection.id,
    created: 0,
    updated: 0,
    bound: 0,
    normalized: 0,
    skipped: 0,
    tokens: [],
    inconsistencies: [],
    modes: options.darkMode ? ensureThemeModes(figma, collection.id) : null
  }

  const define = (name: string, type: VariableType, value: Value) => {
    let variable = existing.get(name)
    if (variable && variable.resolvedType !== type) variable = undefined
    if (variable) result.updated++
    else {
      variable = figma.variables.createVariable(name, collection.id, type)
      existing.set(name, variable)
      result.created++
    }
    for (const modeId of Object.keys(variable.valuesByMode)) variable.setValueForMode(modeId, value)
    return variable
  }

  const bind = (uses: readonly Use[], id: string, counter: 'bound' | 'normalized' = 'bound') => {
    if (!options.apply) return
    for (const use of uses) bindings.push({ use, variableId: id, counter })
  }

  for (const token of plan.colors) {
    const v = define(token.name, 'COLOR', token.color)
    if (result.modes) v.setValueForMode(result.modes.dark, darkColor(token.name, token.color))
    bind(token.uses, v.id)
    if (options.normalize) bind(token.nearUses, v.id, 'normalized')
    if (token.variants.length > 0)
      result.inconsistencies.push({ token: token.name, variants: token.variants })
    result.tokens.push({
      name: token.name,
      type: 'COLOR',
      value: colorToHex(token.color),
      id: v.id,
      uses: token.uses.length
    })
  }
  const familyVar = new Map<string, string>()
  for (const f of plan.families) {
    const v = define(f.name, 'STRING', f.family)
    familyVar.set(f.family, v.id)
    result.tokens.push({ name: f.name, type: 'STRING', value: f.family, id: v.id, uses: 0 })
  }
  for (const t of plan.type) {
    const size = define(`type/${t.name}/size`, 'FLOAT', t.sample.size)
    define(`type/${t.name}/weight`, 'FLOAT', t.sample.weight)
    bind(t.uses, size.id)
    const family = familyVar.get(t.sample.family)
    if (family)
      bind(
        t.uses.map((u) => ({ node: u.node, field: 'fontFamily' })),
        family
      )
    if (t.sample.lineHeight !== null) {
      const lh = define(`type/${t.name}/line-height`, 'FLOAT', t.sample.lineHeight)
      bind(
        t.uses.map((u) => ({ node: u.node, field: 'lineHeight' })),
        lh.id
      )
    }
    result.tokens.push({
      name: `type/${t.name}`,
      type: 'FLOAT',
      value: t.sample.size,
      id: size.id,
      uses: t.uses.length
    })
  }
  for (const token of [...plan.spacing, ...plan.radius]) {
    const v = define(token.name, 'FLOAT', token.value)
    bind(token.uses, v.id)
    result.tokens.push({
      name: token.name,
      type: 'FLOAT',
      value: token.value,
      id: v.id,
      uses: token.uses.length
    })
  }
  return { result, bindings }
}

/** Every layer on the page that the build bound to one of its variables. */
export function boundToCollection(graph: SceneGraph, collectionId: string): number {
  const ids = new Set(
    [...graph.variables.values()].filter((v) => v.collectionId === collectionId).map((v) => v.id)
  )
  let count = 0
  for (const node of graph.getAllNodes())
    for (const id of Object.values(node.boundVariables)) if (ids.has(id)) count++
  return count
}
