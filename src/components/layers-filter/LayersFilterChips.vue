<script setup lang="ts">
import { computed } from 'vue'

import { useLayersMessages } from '@lawha/vue/i18n'

import { useLayersFilterContext } from './context'
import { appearanceLabel, kindLabel, stateLabel } from './labels'
import { layersFilter } from './ui'

interface Chip {
  key: string
  label: string
  color?: string
  remove: () => void
}

/** The active choices as chips, each removable, and Clear all. */
const messages = useLayersMessages()
const styles = layersFilter()
const { settings, facets, clear } = useLayersFilterContext()
const filter = settings.filter

function without<T>(list: T[], value: T) {
  const at = list.indexOf(value)
  if (at !== -1) list.splice(at, 1)
}

const chips = computed<Chip[]>(() => {
  const styleNames = new Map(
    filter.styles.length > 0 ? facets().styles.map((style) => [style.id, style.name]) : []
  )
  return [
    ...filter.kinds.map((kind) => ({
      key: `kind:${kind}`,
      label: kindLabel(messages.value, kind),
      remove: () => without(filter.kinds, kind)
    })),
    ...filter.fonts.map((font) => ({
      key: `font:${font.family}:${font.style ?? ''}`,
      label: font.style ? `${font.family} · ${font.style}` : font.family,
      remove: () => without(filter.fonts, font)
    })),
    ...filter.fills.map((color) => ({
      key: `fill:${color}`,
      label: color,
      color,
      remove: () => without(filter.fills, color)
    })),
    ...filter.styles.map((id) => ({
      key: `style:${id}`,
      label: styleNames.get(id) ?? id,
      remove: () => without(filter.styles, id)
    })),
    ...filter.appearance.map((flag) => ({
      key: `appearance:${flag}`,
      label: appearanceLabel(messages.value, flag),
      remove: () => without(filter.appearance, flag)
    })),
    ...filter.states.map((state) => ({
      key: `state:${state}`,
      label: stateLabel(messages.value, state),
      remove: () => without(filter.states, state)
    }))
  ]
})
</script>

<template>
  <ul v-if="chips.length > 0" data-slot="layers-filter-chips" :class="styles.chips()">
    <li v-for="chip in chips" :key="chip.key" data-slot="chip" :class="styles.chip()">
      <span
        v-if="chip.color"
        :class="styles.chipSwatch()"
        :style="{ backgroundColor: chip.color }"
      />
      <span :class="styles.chipLabel()">{{ chip.label }}</span>
      <button
        type="button"
        :class="styles.chipRemove()"
        :aria-label="messages.removeFilter({ name: chip.label })"
        @click="chip.remove"
      >
        <icon-lucide-x class="size-2.5" />
      </button>
    </li>
    <li>
      <button type="button" data-slot="clear-all" :class="styles.clearAll()" @click="clear">
        {{ messages.clearAll }}
      </button>
    </li>
  </ul>
</template>
