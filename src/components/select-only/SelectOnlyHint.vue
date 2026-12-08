<script setup lang="ts">
import { computed } from 'vue'
import IconFilter from '~icons/lucide/filter'

import type { LayerKind } from '@lawha/core/layers/filter'
import type { SelectOnlyFilter } from '@lawha/core/layers/similar'
import { useCommandMessages, useLayersMessages } from '@lawha/vue/i18n'

import { selectOnlyLabel } from '@/components/select-only/labels'
import { tooltipSurface } from '@/theme/overlay'

/**
 * Below and after the pointer, on screen whatever the interface direction, as the pointer is,
 * while a "select only" marquee is drawn: what it picks, and how many layers
 * the area holds of it so far.
 */
const { hint } = defineProps<{
  hint: {
    /** The pointer, in the canvas area's pixels. */
    x: number
    y: number
    filter: SelectOnlyFilter
    kind: LayerKind | null
    count: number
    /** Whether the pointer is near the area's far edge, so the hint goes before it instead. */
    flip: boolean
  } | null
}>()

const commands = useCommandMessages()
const layers = useLayersMessages()

const label = computed(() =>
  hint
    ? layers.value.selectOnlyHint({
        filter: selectOnlyLabel(commands.value, layers.value, hint.filter, hint.kind)
      })
    : ''
)
</script>

<template>
  <div
    v-if="hint"
    data-test-id="select-only-hint"
    role="status"
    aria-live="polite"
    :style="{ left: `${hint.x}px`, top: `${hint.y}px` }"
    :data-flip="hint.flip || undefined"
    :class="[
      tooltipSurface,
      'pointer-events-none absolute z-20 flex translate-x-4 translate-y-4 items-center gap-1.5 whitespace-nowrap px-2 py-1 text-[11px] data-flip:-translate-x-[calc(100%+1rem)]'
    ]"
  >
    <IconFilter class="size-3 shrink-0 text-accent" aria-hidden="true" />
    <span>{{ label }}</span>
    <span class="text-muted" data-slot="count">{{ layers.selectOnlyCount(hint.count) }}</span>
  </div>
</template>
