<script setup lang="ts">
import { ref } from 'vue'

import type { LayerFontFacet } from '@lawha/core/layers/filter'
import { useLayersMessages } from '@lawha/vue/i18n'

import Tip from '@/components/ui/overlay/Tip.vue'
import AppCheckbox from '@/components/ui/toggle/AppCheckbox.vue'

import { useLayersFilterContext } from './context'
import { toggleIn } from './labels'
import { layersFilter } from './ui'

/** The fonts in scope, each with its faces, for choosing the text to keep. */
const { fonts } = defineProps<{ fonts: LayerFontFacet[] }>()
const { filter } = useLayersFilterContext().settings

const messages = useLayersMessages()
const styles = layersFilter()
const open = ref(new Set<string>())

function hasFamily(family: string) {
  return filter.fonts.some((font) => font.family === family && !font.style)
}

function hasFace(family: string, style: string) {
  return filter.fonts.some((font) => font.family === family && font.style === style)
}

function toggleFamily(family: string) {
  toggleIn(filter.fonts, { family }, (a, b) => a.family === b.family && !a.style && !b.style)
}

function toggleFace(family: string, style: string) {
  toggleIn(filter.fonts, { family, style }, (a, b) => a.family === b.family && a.style === b.style)
}

function toggleOpen(family: string) {
  const next = new Set(open.value)
  if (next.has(family)) next.delete(family)
  else next.add(family)
  open.value = next
}
</script>

<template>
  <p v-if="fonts.length === 0" :class="styles.empty()">{{ messages.noFonts }}</p>
  <ul v-else data-slot="fonts" :class="styles.fonts()">
    <li v-for="font in fonts" :key="font.family" data-slot="font" :data-family="font.family">
      <div :class="styles.fontRow()">
        <button
          type="button"
          :class="styles.fontToggle()"
          :data-open="open.has(font.family)"
          :aria-expanded="open.has(font.family)"
          :aria-label="messages.anyFace"
          @click="toggleOpen(font.family)"
        >
          <icon-lucide-chevron-right class="size-3" />
        </button>
        <label :class="styles.option({ class: 'flex-1' })">
          <AppCheckbox
            :model-value="hasFamily(font.family)"
            :ariaLabel="font.family"
            @update:model-value="toggleFamily(font.family)"
          />
          <span
            :class="styles.optionLabel()"
            :style="font.missing ? undefined : { fontFamily: font.family }"
          >
            {{ font.family }}
          </span>
          <Tip v-if="font.missing" :label="messages.missingFont">
            <icon-lucide-triangle-alert
              data-slot="missing-font"
              :aria-label="messages.missingFont"
              :class="styles.missing({ class: 'size-3' })"
            />
          </Tip>
          <span :class="styles.optionCount()">{{ font.count }}</span>
        </label>
      </div>
      <ul v-if="open.has(font.family)" :class="styles.faces()">
        <li v-for="face in font.faces" :key="face.name">
          <label :class="styles.option()">
            <AppCheckbox
              :model-value="hasFace(font.family, face.name)"
              :ariaLabel="`${font.family} ${face.name}`"
              @update:model-value="toggleFace(font.family, face.name)"
            />
            <span :class="styles.optionLabel()">{{ face.name }}</span>
            <icon-lucide-triangle-alert
              v-if="face.missing"
              :aria-label="messages.missingFont"
              :class="styles.missing({ class: 'size-3' })"
            />
            <span :class="styles.optionCount()">{{ face.count }}</span>
          </label>
        </li>
      </ul>
    </li>
  </ul>
</template>
