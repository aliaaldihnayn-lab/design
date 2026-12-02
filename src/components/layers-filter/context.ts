import { inject, provide, type InjectionKey } from 'vue'

import type { LayersFilter } from '@/app/editor/layers-filter/use'

const LAYERS_FILTER_KEY: InjectionKey<LayersFilter> = Symbol('layers-filter')

/** Hands the panel's filter to the parts of its bar and popover. */
export function provideLayersFilter(filter: LayersFilter) {
  provide(LAYERS_FILTER_KEY, filter)
}

export function useLayersFilterContext(): LayersFilter {
  const filter = inject(LAYERS_FILTER_KEY)
  if (!filter) throw new Error('[lawha] useLayersFilterContext() called outside the layers filter')
  return filter
}
