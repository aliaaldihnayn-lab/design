import { useDebounceFn } from '@vueuse/core'
import { computed, ref, shallowRef, watch } from 'vue'

import {
  LayerFilterIndex,
  emptyLayerFilter,
  isLayerFilterActive,
  type LayerFilterFacets,
  type LayerFilterResult
} from '@lawha/core/layers/filter'
import { useEditorEvent } from '@lawha/vue/editor/events'
import type { LayerTreeFilter } from '@lawha/vue/primitives/LayerTree'

import { useEditorStore } from '@/app/editor/active-store'

import { layersFilterSettings } from './session'

/** How long edits settle before the filter runs again, so typing on the canvas stays smooth. */
const GRAPH_SETTLE_MS = 150

const EMPTY_RESULT: LayerFilterResult = {
  matches: [],
  context: new Set(),
  pages: new Map(),
  nameError: null
}

/**
 * The layers panel's filter for this tab: its settings, kept while the tab is open, an index
 * over the scene graph that edits update one layer at a time, and the matches the tree shows.
 */
export function useLayersFilter() {
  const store = useEditorStore()
  const settings = layersFilterSettings(store)
  let index = new LayerFilterIndex(store.graph, settings.scope, store.state.currentPageId)
  /** Bumped whenever the index learns something, so facets are read again. */
  const revision = ref(0)
  const result = shallowRef<LayerFilterResult>(EMPTY_RESULT)

  const active = computed(() => isLayerFilterActive(settings.filter))

  function run() {
    result.value = active.value ? index.query(settings.filter) : EMPTY_RESULT
  }
  const runSettled = useDebounceFn(run, GRAPH_SETTLE_MS)

  function changed() {
    revision.value++
    if (active.value) void runSettled()
  }

  useEditorEvent('graph:replaced', () => {
    index = new LayerFilterIndex(store.graph, settings.scope, store.state.currentPageId)
    changed()
  })
  useEditorEvent('page:changed', (pageId) => {
    index.setScope(settings.scope, pageId)
    revision.value++
    run()
  })
  useEditorEvent('node:created', (node) => {
    index.update(node.id)
    index.markEdited(node.id, Date.now())
    changed()
  })
  useEditorEvent('node:updated', (id) => {
    index.update(id)
    index.markEdited(id, Date.now())
    changed()
  })
  useEditorEvent('node:deleted', (id) => {
    index.remove(id)
    changed()
  })
  const restructured = () => {
    index.restructured()
    changed()
  }
  useEditorEvent('node:reparented', restructured)
  useEditorEvent('node:reordered', restructured)
  const fontsChanged = () => {
    index.fontsChanged()
    revision.value++
  }
  useEditorEvent('font:loaded', fontsChanged)
  useEditorEvent('font:resolution-changed', fontsChanged)

  // Choices apply at once; the search box debounces its own typing.
  watch(
    () => [settings.filter, settings.scope] as const,
    () => {
      index.setScope(settings.scope, store.state.currentPageId)
      revision.value++
      run()
    },
    { deep: true, immediate: true }
  )

  /** What the scope holds, read only while the filter's choices are open. */
  function facets(): LayerFilterFacets {
    void revision.value
    return index.facets()
  }

  /** The matches on the current page, which the canvas can select. */
  const pageMatches = computed(() =>
    result.value.matches.filter((id) => result.value.pages.get(id) === store.state.currentPageId)
  )

  const treeFilter = computed<LayerTreeFilter | null>(() =>
    active.value
      ? { matches: result.value.matches, context: result.value.context, flat: settings.flat }
      : null
  )

  function selectAll() {
    if (pageMatches.value.length > 0) store.select(pageMatches.value)
  }

  /** Selects the match after (or before) the current selection, wrapping round. */
  function step(direction: 1 | -1) {
    const ids = pageMatches.value
    if (ids.length === 0) return
    const selected = ids.findIndex((id) => store.state.selectedIds.has(id))
    const first = direction === 1 ? 0 : ids.length - 1
    const next = selected === -1 ? first : (selected + direction + ids.length) % ids.length
    const id = ids[next]
    if (id) store.select([id])
  }

  function clear() {
    Object.assign(settings.filter, emptyLayerFilter())
  }

  return {
    settings,
    active,
    result,
    pageMatches,
    treeFilter,
    facets,
    revision,
    selectAll,
    step,
    clear
  }
}

export type LayersFilter = ReturnType<typeof useLayersFilter>
