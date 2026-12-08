import type { SceneNode } from '@lawha/scene-graph'

import type { LayerFacts, LayerKind } from '#core/layers/filter'

import type { SelectOnlyFilter, SimilarCriterion } from './types'

/** What a selected layer offers for comparison, read once before the search. */
export interface SimilarTemplate {
  kind: LayerKind | null
  type: SceneNode['type']
  families: ReadonlySet<string>
  faces: ReadonlySet<string>
  fontSizes: ReadonlySet<number>
  fills: ReadonlySet<string>
  strokes: ReadonlySet<string>
  textStyles: ReadonlySet<string>
  effectStyle: string | null
  component: string | null
  name: string
}

/** Kinds a "select only" family covers. */
const SELECT_ONLY_KINDS: Record<Exclude<SelectOnlyFilter, 'all' | 'same'>, readonly LayerKind[]> = {
  text: ['text'],
  shapes: ['rectangle', 'ellipse', 'polygon', 'line', 'vector', 'shape'],
  images: ['image'],
  frames: ['frame', 'section'],
  components: ['component', 'component-set', 'instance']
}

/**
 * The kind a layer is matched by: image for a layer showing an image, whatever shape holds it, as
 * people see it, and otherwise its type's kind.
 */
export function primaryKind(facts: LayerFacts): LayerKind | null {
  if (facts.kinds.has('image')) return 'image'
  for (const kind of facts.kinds) return kind
  return null
}

function textStyleIds(node: SceneNode): Set<string> {
  const ids = new Set<string>()
  if (node.textStyleId) ids.add(node.textStyleId)
  for (const run of node.styleRuns) if (run.style.textStyleId) ids.add(run.style.textStyleId)
  return ids
}

/** The main component an instance shows, or the component itself, which its instances match. */
function componentKey(node: SceneNode): string | null {
  if (node.type === 'INSTANCE') return node.componentId
  if (node.type === 'COMPONENT') return node.id
  return null
}

export function similarTemplate(node: SceneNode, facts: LayerFacts): SimilarTemplate {
  return {
    kind: primaryKind(facts),
    type: node.type,
    families: facts.families,
    faces: new Set(facts.faces.keys()),
    fontSizes: facts.fontSizes,
    fills: facts.fills,
    strokes: facts.strokes,
    textStyles: textStyleIds(node),
    effectStyle: node.effectStyleId,
    component: componentKey(node),
    name: facts.normalizedName
  }
}

function shares<T>(a: ReadonlySet<T>, b: ReadonlySet<T>): boolean {
  for (const value of a) if (b.has(value)) return true
  return false
}

/** Shares a value, or has none where the template has none, as a layer without a stroke matches. */
function sharesOrBothEmpty<T>(template: ReadonlySet<T>, candidate: ReadonlySet<T>): boolean {
  return template.size === 0 ? candidate.size === 0 : shares(template, candidate)
}

type CriterionTest = (template: SimilarTemplate, node: SceneNode, facts: LayerFacts) => boolean

const CRITERIA: Record<SimilarCriterion, CriterionTest> = {
  type: (template, node, facts) =>
    template.kind ? facts.kinds.has(template.kind) : node.type === template.type,
  // Font criteria compare text only: a layer without text has no font to share.
  font: (template, _node, facts) => shares(template.families, facts.families),
  'font-face': (template, _node, facts) => shares(template.faces, new Set(facts.faces.keys())),
  'font-size': (template, _node, facts) =>
    facts.families.size > 0 && shares(template.fontSizes, facts.fontSizes),
  fill: (template, _node, facts) => sharesOrBothEmpty(template.fills, facts.fills),
  stroke: (template, _node, facts) => sharesOrBothEmpty(template.strokes, facts.strokes),
  // A style, an instance's main component, or a name the template lacks matches nothing.
  'text-style': (template, node) => shares(template.textStyles, textStyleIds(node)),
  'effect-style': (template, node) =>
    template.effectStyle !== null && node.effectStyleId === template.effectStyle,
  component: (template, node) =>
    template.component !== null &&
    node.type === 'INSTANCE' &&
    node.componentId === template.component,
  name: (template, _node, facts) => template.name !== '' && facts.normalizedName === template.name
}

/** Whether a criterion can find anything for a template, so commands that cannot are off. */
export function criterionApplies(template: SimilarTemplate, criterion: SimilarCriterion): boolean {
  switch (criterion) {
    case 'font':
    case 'font-face':
    case 'font-size':
      return template.families.size > 0
    case 'text-style':
      return template.textStyles.size > 0
    case 'effect-style':
      return template.effectStyle !== null
    case 'component':
      return template.component !== null
    case 'name':
      return template.name !== ''
    default:
      return true
  }
}

/**
 * A test for layers like any of the templates: each criterion holds against the same template, so
 * selecting a red text and a blue rectangle finds red texts and blue rectangles, not red rectangles.
 */
export function similarMatcher(
  templates: readonly SimilarTemplate[],
  criteria: readonly SimilarCriterion[]
): (node: SceneNode, facts: LayerFacts) => boolean {
  const tests = criteria.map((criterion) => CRITERIA[criterion])
  return (node, facts) =>
    templates.some((template) => tests.every((test) => test(template, node, facts)))
}

/** A test for the layers a "select only" filter keeps; null keeps every layer. */
export function selectOnlyMatcher(
  filter: SelectOnlyFilter,
  templates: readonly SimilarTemplate[]
): ((node: SceneNode, facts: LayerFacts) => boolean) | null {
  if (filter === 'all') return null
  if (filter === 'same') {
    return templates.length > 0 ? similarMatcher(templates, ['type']) : null
  }
  const kinds = SELECT_ONLY_KINDS[filter]
  return (_node, facts) => kinds.some((kind) => facts.kinds.has(kind))
}

/** The family a "same as selection" filter stands for, to name it while dragging. */
export function selectOnlyKind(
  filter: SelectOnlyFilter,
  templates: readonly SimilarTemplate[]
): LayerKind | null {
  if (filter !== 'same') return null
  const kinds = new Set(templates.map((template) => template.kind))
  const [only] = kinds
  return kinds.size === 1 ? only : null
}
