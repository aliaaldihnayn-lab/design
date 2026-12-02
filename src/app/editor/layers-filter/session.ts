import { reactive } from 'vue'

import {
  emptyLayerFilter,
  type LayerFilter,
  type LayerFilterScope
} from '@lawha/core/layers/filter'

/** What a document tab's layers filter is set to, kept while the tab is open. */
export interface LayersFilterSettings {
  filter: LayerFilter
  scope: LayerFilterScope
  /** Whether matches are listed flat rather than in the tree. */
  flat: boolean
}

/**
 * Each tab's settings, by its editor store: a tab remounts its panels when it becomes active
 * again, and the filter it had comes back with them; closing the tab lets them go.
 */
const settingsByStore = new WeakMap<object, LayersFilterSettings>()

export function layersFilterSettings(store: object): LayersFilterSettings {
  const known = settingsByStore.get(store)
  if (known) return known
  const settings = reactive<LayersFilterSettings>({
    filter: emptyLayerFilter(),
    scope: 'page',
    flat: false
  })
  settingsByStore.set(store, settings)
  return settings
}
