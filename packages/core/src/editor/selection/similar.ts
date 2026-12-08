import type { Rect } from '@lawha/scene-graph/primitives'

import type { EditorContext } from '#core/editor/types'
import { LayerFilterIndex } from '#core/layers/filter'
import {
  criterionApplies,
  findSimilarLayers,
  prepareAreaSelection,
  readTemplates,
  selectOnlyKind,
  selectOnlyMatcher,
  type AreaSelection,
  type SelectOnlyFilter,
  type SimilarCriterion,
  type SimilarScope,
  type SimilarTemplate
} from '#core/layers/similar'

/** A marquee that picks only some layers, prepared when it starts. */
export interface FilteredMarquee extends AreaSelection {
  filter: Exclude<SelectOnlyFilter, 'all'>
  /** The kind "same as selection" stands for, when the selection is all of one kind. */
  kind: ReturnType<typeof selectOnlyKind>
}

/**
 * Select Same and Select Similar, as Illustrator's Select › Same and Figma's Select matching
 * layers: the selection is the template, and the layers like it on the page or in its frame
 * become the selection.
 */
export function createSimilarSelectionActions(
  ctx: EditorContext,
  select: (ids: string[], additive?: boolean) => void
) {
  // One index for the document, whose facts each edit refreshes for the layers it touches, so a
  // marquee on a large page reads every layer once rather than on every press.
  let cached: LayerFilterIndex | null = null
  let cachedGraph: EditorContext['graph'] | null = null
  const forget = (id: string) => cached?.update(id)
  ctx.onEditorEvent('node:created', (node) => forget(node.id))
  ctx.onEditorEvent('node:updated', forget)
  ctx.onEditorEvent('node:deleted', (id) => cached?.remove(id))
  ctx.onEditorEvent('graph:replaced', () => {
    cached = null
  })

  function index() {
    if (!cached || cachedGraph !== ctx.graph) {
      cached = new LayerFilterIndex(ctx.graph, 'page', ctx.state.currentPageId)
      cachedGraph = ctx.graph
    }
    cached.setScope('page', ctx.state.currentPageId)
    return cached
  }

  function templates(): SimilarTemplate[] {
    return readTemplates(ctx.graph, ctx.state.selectedIds, index())
  }

  /**
   * What Select Similar compares: the type, and the main component when every selected layer is
   * an instance, as Figma's Select matching layers keeps to one component.
   */
  function similarCriteria(): SimilarCriterion[] {
    const selected = templates()
    const instances = selected.length > 0 && selected.every((t) => t.type === 'INSTANCE')
    return instances ? ['type', 'component'] : ['type']
  }

  /** Whether some selected layer has what a criterion compares, such as text for a font. */
  function canSelectSimilar(criterion: SimilarCriterion = 'type'): boolean {
    return templates().some((template) => criterionApplies(template, criterion))
  }

  /**
   * Selects the layers like the selection by every criterion, at any depth, leaving hidden and
   * locked ones out; returns how many layers are selected after. The selection stays when nothing
   * matches.
   */
  function selectSimilar(
    criteria: readonly SimilarCriterion[] = similarCriteria(),
    options: { scope?: SimilarScope; area?: Rect } = {}
  ): number {
    const ids = findSimilarLayers(
      ctx.graph,
      ctx.state.selectedIds,
      criteria,
      {
        pageId: ctx.state.currentPageId,
        scope: options.scope ?? ctx.state.selectSimilar.scope,
        area: options.area
      },
      index()
    )
    if (ids.length > 0) select(ids)
    return ctx.state.selectedIds.size
  }

  function setSelectSimilarScope(scope: SimilarScope) {
    ctx.state.selectSimilar = { ...ctx.state.selectSimilar, scope }
  }

  function setMarqueeSelectOnly(only: SelectOnlyFilter) {
    ctx.state.selectSimilar = { ...ctx.state.selectSimilar, only }
  }

  /**
   * Prepares a marquee that picks only some layers, from the filter given or the one set, with the
   * selection as the template for "same as selection". None when every layer would do.
   */
  function prepareFilteredMarquee(
    filter: SelectOnlyFilter = ctx.state.selectSimilar.only
  ): FilteredMarquee | null {
    if (filter === 'all') return null
    const shared = index()
    const selected = readTemplates(ctx.graph, ctx.state.selectedIds, shared)
    const test = selectOnlyMatcher(filter, selected)
    if (!test) return null
    const area = prepareAreaSelection(ctx.graph, ctx.state.currentPageId, test, shared)
    return {
      ...area,
      filter,
      kind: selectOnlyKind(filter, selected)
    }
  }

  return {
    canSelectSimilar,
    prepareFilteredMarquee,
    selectSimilar,
    setMarqueeSelectOnly,
    setSelectSimilarScope,
    similarCriteria
  }
}
