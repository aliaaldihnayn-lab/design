import type { LayerKind } from '@lawha/core/layers/filter'
import type { SelectOnlyFilter } from '@lawha/core/layers/similar'
import type { useCommandMessages, useLayersMessages } from '@lawha/vue/i18n'

import { kindLabel } from '@/components/layers-filter/labels'

type CommandMessages = ReturnType<typeof useCommandMessages>['value']
type LayersMessages = ReturnType<typeof useLayersMessages>['value']

const FILTER_KEYS = {
  all: 'selectOnlyAll',
  same: 'selectOnlySame',
  text: 'selectOnlyText',
  shapes: 'selectOnlyShapes',
  images: 'selectOnlyImages',
  frames: 'selectOnlyFrames',
  components: 'selectOnlyComponents'
} as const satisfies Record<SelectOnlyFilter, keyof CommandMessages>

/**
 * What a Select Only filter is called: "same type as selection" names the kind the selection is
 * when it is all one kind, so the marquee says "Text" rather than what it copies.
 */
export function selectOnlyLabel(
  commands: CommandMessages,
  layers: LayersMessages,
  filter: SelectOnlyFilter,
  kind: LayerKind | null = null
): string {
  if (filter === 'same' && kind) return kindLabel(layers, kind)
  return commands[FILTER_KEYS[filter]]
}
