<script setup lang="ts">
import {
  DropdownMenuContent,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger
} from 'reka-ui'
import { computed } from 'vue'
import IconChevronDown from '~icons/lucide/chevron-down'
import IconFilter from '~icons/lucide/filter'
import IconX from '~icons/lucide/x'

import { SELECT_ONLY_FILTERS, type SelectOnlyFilter } from '@lawha/core/layers/similar'
import { useCommandMessages, useLayersMessages, useMenuMessages } from '@lawha/vue/i18n'

import { useEditorStore } from '@/app/editor/active-store'
import { selectOnlyLabel } from '@/components/select-only/labels'
import IconButton from '@/components/ui/button/IconButton.vue'
import { menu, useMenuUI } from '@/components/ui/menu/menu'

/**
 * Over the toolbar while Select Only is on: names what a marquee picks, lets another be chosen,
 * and turns it off, so a marquee that skips layers never surprises.
 */
const store = useEditorStore()
const commands = useCommandMessages()
const layers = useLayersMessages()
const menuT = useMenuMessages()
const menuCls = useMenuUI({ content: 'min-w-48' })
const itemClass = menu({ justify: 'start' }).item()

const filter = computed(() => store.state.selectSimilar.only)
const shown = computed(() => filter.value !== 'all' && store.state.activeTool === 'SELECT')
const label = computed(() =>
  layers.value.selectOnlyHint({
    filter: selectOnlyLabel(commands.value, layers.value, filter.value)
  })
)

function choose(value: unknown) {
  if (typeof value !== 'string') return
  const next = SELECT_ONLY_FILTERS.find((option) => option === value)
  if (next) store.setMarqueeSelectOnly(next)
}

function optionLabel(option: SelectOnlyFilter) {
  return selectOnlyLabel(commands.value, layers.value, option)
}
</script>

<template>
  <div
    v-if="shown"
    data-canvas-obstacle
    data-test-id="select-only-chip"
    class="absolute bottom-18 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5 rounded-lg bg-panel p-0.5 text-[11px] shadow-[0_8px_30px_rgb(0_0_0/0.4)]"
  >
    <DropdownMenuRoot>
      <DropdownMenuTrigger
        :aria-label="menuT.selectOnly"
        class="flex items-center gap-1.5 rounded-md px-2 py-1 text-surface hover:bg-hover"
      >
        <IconFilter class="size-3 text-accent" aria-hidden="true" />
        <span>{{ label }}</span>
        <IconChevronDown class="size-3 text-muted" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent side="top" :side-offset="8" align="center" :class="menuCls.content">
          <DropdownMenuRadioGroup :model-value="filter" @update:model-value="choose">
            <DropdownMenuRadioItem
              v-for="option in SELECT_ONLY_FILTERS"
              :key="option"
              :value="option"
              :class="itemClass"
            >
              <span class="inline-flex size-3.5 items-center justify-center" aria-hidden="true">
                <DropdownMenuItemIndicator>
                  <icon-lucide-check class="size-3.5" />
                </DropdownMenuItemIndicator>
              </span>
              <span>{{ optionLabel(option) }}</span>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </DropdownMenuRoot>
    <IconButton
      :label="layers.selectOnlyClear"
      data-test-id="select-only-clear"
      @click="store.setMarqueeSelectOnly('all')"
    >
      <IconX class="size-3.5" aria-hidden="true" />
    </IconButton>
  </div>
</template>
