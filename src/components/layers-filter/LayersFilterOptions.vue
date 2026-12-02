<script setup lang="ts">
import { computed } from 'vue'

import {
  LAYER_APPEARANCE,
  LAYER_KINDS,
  LAYER_STATES,
  type LayerFilterFacets
} from '@lawha/core/layers/filter'
import { useLayersMessages } from '@lawha/vue/i18n'

import Tip from '@/components/ui/overlay/Tip.vue'
import SegmentedControl from '@/components/ui/select/SegmentedControl.vue'
import AppCheckbox from '@/components/ui/toggle/AppCheckbox.vue'

import { useLayersFilterContext } from './context'
import { appearanceLabel, kindLabel, stateLabel, toggleIn } from './labels'
import LayersFilterFonts from './LayersFilterFonts.vue'
import { layersFilter } from './ui'

/** The filter popover's choices, counted over what the scope holds. */
const { facets } = defineProps<{ facets: LayerFilterFacets }>()

const messages = useLayersMessages()
const styles = layersFilter()
const { settings } = useLayersFilterContext()
const filter = settings.filter

const scopeOptions = computed(() => [
  { value: 'page', label: messages.value.scopePage },
  { value: 'document', label: messages.value.scopeDocument }
])
const scope = computed({
  get: () => settings.scope,
  set: (value: string) => {
    if (value === 'page' || value === 'document') settings.scope = value
  }
})
/** The fill colours most layers use first; a long tail is rarely what one looks for. */
const fills = computed(() => facets.fills.slice(0, 24))
</script>

<template>
  <div :class="styles.popoverBody()" data-slot="layers-filter-options">
    <section :class="styles.section()" aria-labelledby="layers-filter-scope">
      <h3 id="layers-filter-scope" :class="styles.sectionTitle()">{{ messages.scope }}</h3>
      <SegmentedControl v-model="scope" :options="scopeOptions" :label="messages.scope" />
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-name">
      <h3 id="layers-filter-name" :class="styles.sectionTitle()">{{ messages.name }}</h3>
      <label :class="styles.option()">
        <AppCheckbox
          :model-value="filter.regex"
          :ariaLabel="messages.regex"
          @update:model-value="filter.regex = $event"
        />
        <span :class="styles.optionLabel()">{{ messages.regex }}</span>
        <icon-lucide-regex class="size-3 text-muted" />
      </label>
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-kinds">
      <h3 id="layers-filter-kinds" :class="styles.sectionTitle()">{{ messages.kinds }}</h3>
      <div :class="styles.options()">
        <label
          v-for="kind in LAYER_KINDS"
          :key="kind"
          :class="styles.option()"
          :data-kind="kind"
          :data-empty="!facets.kinds[kind]"
        >
          <AppCheckbox
            :model-value="filter.kinds.includes(kind)"
            :ariaLabel="kindLabel(messages, kind)"
            @update:model-value="toggleIn(filter.kinds, kind)"
          />
          <span :class="styles.optionLabel()">{{ kindLabel(messages, kind) }}</span>
          <span :class="styles.optionCount()">{{ facets.kinds[kind] ?? 0 }}</span>
        </label>
      </div>
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-fonts">
      <h3 id="layers-filter-fonts" :class="styles.sectionTitle()">{{ messages.fonts }}</h3>
      <LayersFilterFonts :fonts="facets.fonts" />
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-fills">
      <h3 id="layers-filter-fills" :class="styles.sectionTitle()">{{ messages.fills }}</h3>
      <p v-if="fills.length === 0" :class="styles.empty()">{{ messages.noFills }}</p>
      <div v-else :class="styles.swatches()">
        <Tip v-for="fill in fills" :key="fill.color" :label="fill.color">
          <button
            type="button"
            data-slot="fill-swatch"
            :class="styles.swatch()"
            :data-active="filter.fills.includes(fill.color)"
            :aria-pressed="filter.fills.includes(fill.color)"
            :aria-label="fill.color"
            @click="toggleIn(filter.fills, fill.color)"
          >
            <span :class="styles.swatchColor()" :style="{ backgroundColor: fill.color }" />
            <span class="tabular-nums">{{ fill.count }}</span>
          </button>
        </Tip>
      </div>
    </section>

    <section
      v-if="facets.styles.length > 0"
      :class="styles.section()"
      aria-labelledby="layers-filter-styles"
    >
      <h3 id="layers-filter-styles" :class="styles.sectionTitle()">{{ messages.styles }}</h3>
      <label v-for="style in facets.styles" :key="style.id" :class="styles.option()">
        <AppCheckbox
          :model-value="filter.styles.includes(style.id)"
          :ariaLabel="style.name"
          @update:model-value="toggleIn(filter.styles, style.id)"
        />
        <span :class="styles.optionLabel()">{{ style.name }}</span>
        <span :class="styles.optionCount()">{{ style.count }}</span>
      </label>
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-appearance">
      <h3 id="layers-filter-appearance" :class="styles.sectionTitle()">
        {{ messages.appearance }}
      </h3>
      <label v-for="flag in LAYER_APPEARANCE" :key="flag" :class="styles.option()">
        <AppCheckbox
          :model-value="filter.appearance.includes(flag)"
          :ariaLabel="appearanceLabel(messages, flag)"
          @update:model-value="toggleIn(filter.appearance, flag)"
        />
        <span :class="styles.optionLabel()">{{ appearanceLabel(messages, flag) }}</span>
      </label>
    </section>

    <section :class="styles.section()" aria-labelledby="layers-filter-states">
      <h3 id="layers-filter-states" :class="styles.sectionTitle()">{{ messages.states }}</h3>
      <div :class="styles.options()">
        <label v-for="state in LAYER_STATES" :key="state" :class="styles.option()">
          <AppCheckbox
            :model-value="filter.states.includes(state)"
            :ariaLabel="stateLabel(messages, state)"
            @update:model-value="toggleIn(filter.states, state)"
          />
          <span :class="styles.optionLabel()">{{ stateLabel(messages, state) }}</span>
        </label>
      </div>
    </section>
  </div>
</template>
