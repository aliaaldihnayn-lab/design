<script setup lang="ts">
import { watchDebounced } from '@vueuse/core'
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { computed, ref, shallowRef, watch, watchEffect } from 'vue'

import type { LayerFilterFacets } from '@lawha/core/layers/filter'
import { useLayersMessages } from '@lawha/vue/i18n'

import type { LayersFilter } from '@/app/editor/layers-filter/use'
import HelpContextButton from '@/components/help/HelpContextButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import { usePopoverUI } from '@/components/ui/overlay/popover'
import Tip from '@/components/ui/overlay/Tip.vue'

import { provideLayersFilter } from './context'
import LayersFilterChips from './LayersFilterChips.vue'
import LayersFilterOptions from './LayersFilterOptions.vue'
import { layersFilter } from './ui'

/** How long typing settles before the search runs. */
const SEARCH_DEBOUNCE_MS = 120

/** The layers panel's search box, filter button and popover, active filters, and results. */
const { filter } = defineProps<{ filter: LayersFilter }>()
const emit = defineEmits<{ focusTree: [] }>()

provideLayersFilter(filter)
const messages = useLayersMessages()
const styles = layersFilter()
const popover = usePopoverUI({ content: styles.popover() })
const { settings } = filter

const query = ref(settings.filter.name)
watchDebounced(
  query,
  (value) => {
    settings.filter.name = value
  },
  { debounce: SEARCH_DEBOUNCE_MS }
)
// Clear all, or another view of this tab, changes the name without the box.
watch(
  () => settings.filter.name,
  (name) => {
    if (name !== query.value) query.value = name
  }
)

const open = ref(false)
/** What the popover counts, read again while it is open and kept as it closes. */
const facets = shallowRef<LayerFilterFacets | null>(null)
watchEffect(() => {
  if (open.value) facets.value = filter.facets()
})

/** How many choices the popover has set, which its button shows. */
const chosen = computed(() => {
  const f = settings.filter
  return (
    f.kinds.length +
    f.fonts.length +
    f.fills.length +
    f.styles.length +
    f.appearance.length +
    f.states.length
  )
})

const count = computed(() => filter.result.value.matches.length)

function clearSearch() {
  query.value = ''
  settings.filter.name = ''
}

function onSearchKeydown(event: KeyboardEvent) {
  if (event.code === 'Enter' || event.code === 'NumpadEnter') {
    event.preventDefault()
    // Search now rather than after the pause, so Enter always steps through current matches.
    settings.filter.name = query.value
    filter.step(event.shiftKey ? -1 : 1)
  } else if (event.code === 'ArrowDown') {
    event.preventDefault()
    emit('focusTree')
  } else if (event.code === 'Escape' && query.value !== '') {
    event.preventDefault()
    event.stopPropagation()
    clearSearch()
  }
}
</script>

<template>
  <div data-test-id="layers-filter" :class="styles.bar()">
    <div :class="styles.searchRow()">
      <AppInput
        v-model="query"
        type="search"
        data-slot="layers-search"
        :class="styles.search()"
        :placeholder="messages.search"
        :aria-label="messages.search"
        :state="filter.result.value.nameError ? 'invalid' : 'idle'"
        @keydown="onSearchKeydown"
      >
        <template #leading><icon-lucide-search class="size-3" /></template>
        <template v-if="query" #trailing>
          <IconButton :label="messages.clearSearch" size="xs" @click="clearSearch">
            <icon-lucide-x class="size-3" />
          </IconButton>
        </template>
      </AppInput>
      <PopoverRoot v-model:open="open">
        <PopoverTrigger as-child>
          <IconButton
            :label="messages.filter"
            :active="chosen > 0"
            :class="styles.filterButton()"
            :data-active="chosen > 0"
            toggle
          >
            <icon-lucide-list-filter class="size-3.5" />
            <span v-if="chosen > 0" :class="styles.filterCount()">{{ chosen }}</span>
          </IconButton>
        </PopoverTrigger>
        <PopoverPortal>
          <PopoverContent
            data-test-id="layers-filter-popover"
            :class="popover.content"
            side="bottom"
            align="start"
            :side-offset="4"
            :collision-padding="8"
          >
            <LayersFilterOptions v-if="facets" :facets="facets" />
          </PopoverContent>
        </PopoverPortal>
      </PopoverRoot>
      <HelpContextButton slug="layers-panel" />
    </div>
    <template v-if="filter.active.value">
      <LayersFilterChips />
      <div data-slot="layers-filter-results" :class="styles.results()">
        <Tip v-if="filter.result.value.nameError" :label="filter.result.value.nameError">
          <span role="status" :class="styles.error()">{{ messages.invalidPattern }}</span>
        </Tip>
        <span
          v-else
          role="status"
          data-slot="match-count"
          :data-count="count"
          :class="styles.count()"
        >
          {{ count === 0 ? messages.noMatches : messages.matches(count) }}
        </span>
        <IconButton
          :label="messages.flatList"
          :active="settings.flat"
          toggle
          @click="settings.flat = !settings.flat"
        >
          <icon-lucide-list v-if="settings.flat" class="size-3.5" />
          <icon-lucide-list-tree v-else class="size-3.5" />
        </IconButton>
        <IconButton
          :label="messages.selectAll"
          :disabled="filter.pageMatches.value.length === 0"
          @click="filter.selectAll"
        >
          <icon-lucide-square-mouse-pointer class="size-3.5" />
        </IconButton>
      </div>
    </template>
  </div>
</template>
