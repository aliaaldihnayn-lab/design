<script setup lang="ts">
import { useMutationObserver } from '@vueuse/core'
import { tv } from 'tailwind-variants'
import {
  computed,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  shallowRef,
  watchEffect
} from 'vue'

import { useI18n } from '@lawha/vue/i18n'

import type { PanelSection } from '@/app/editor/properties-panel/tabs'
import Tip from '@/components/ui/overlay/Tip.vue'
import reorderTheme from '@/theme/panel/reorder'

import { useSectionReorder, type SectionScope } from './sectionReorder'

/**
 * Holds one section of the properties panel in its place in the tab's order. Movable sections
 * show a grip at their start edge to drag them by, and move with Alt+↑ or Alt+↓ while the grip or
 * the section's header has focus.
 */
const { section, scope } = defineProps<{ section: PanelSection; scope: SectionScope }>()

const { panels } = useI18n()
const styles = tv(reorderTheme)()
const reorder = useSectionReorder()
const root = shallowRef<HTMLElement>()
const handle = shallowRef<HTMLElement>()
const name = shallowRef<string>(section)

/** Whether the section draws anything with a header; one with nothing to show has no grip. */
const drawn = shallowRef(false)
function readDrawn() {
  drawn.value = !!root.value?.isConnected && !!root.value.querySelector('[data-slot=header]')
}
function hide() {
  drawn.value = false
  reorder?.setDrawn(scope, section, false)
}
onMounted(readDrawn)
onActivated(readDrawn)
onDeactivated(hide)
onBeforeUnmount(hide)
useMutationObserver(root, readDrawn, { childList: true, subtree: true })
watchEffect(() => reorder?.setDrawn(scope, section, drawn.value))

const movable = computed(() => !!reorder?.enabled.value && reorder.shown.value.includes(section))
const order = computed(() => reorder?.rank(section) ?? 0)
const drag = computed(() => (reorder?.enabled.value ? reorder.drag(scope) : undefined))
const id = computed(() => reorder?.dragId(scope, section) ?? section)
const dropPosition = computed(() => {
  const state = drag.value
  if (!state || state.instructionTargetId.value !== id.value) return undefined
  const operation = state.instruction.value?.operation
  if (operation === 'reorder-before') return 'before'
  if (operation === 'reorder-after') return 'after'
  return undefined
})

/** The section's own heading, which the grip is named after. */
function readName() {
  const heading = root.value?.querySelector('[role=heading]')?.textContent?.trim()
  const label = root.value?.querySelector('section[aria-label]')?.getAttribute('aria-label')
  name.value = label || heading || section
}

watchEffect(() => {
  const element = root.value
  const state = drag.value
  if (!state) return
  state.setupItem(movable.value ? (element ?? null) : null, () => ({ id: id.value }), handle.value)
})
onBeforeUnmount(() => drag.value?.setupItem(null, () => ({ id: id.value })))

function onKeydown(event: KeyboardEvent) {
  if (!movable.value || !reorder) return
  if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return
  const target = event.target instanceof Element ? event.target : null
  const onHandle = target === handle.value
  const onHeader = !!target?.closest('[data-slot=header]')
  if (!(onHandle || (onHeader && event.altKey))) return
  event.preventDefault()
  event.stopPropagation()
  readName()
  reorder.step(section, event.code === 'ArrowUp' ? -1 : 1)
  const shown = reorder.shown.value
  reorder.announcement.value = panels.value.movedItem({
    name: name.value,
    position: String(shown.indexOf(section) + 1),
    count: String(shown.length)
  })
}
</script>

<template>
  <div
    ref="root"
    :data-panel-section="section"
    :data-dragging="drag?.draggingId.value === id || undefined"
    :data-drop="dropPosition"
    :class="styles.section()"
    :style="{ order }"
    @keydown="onKeydown"
    @pointerenter="readName"
    @focusin="readName"
  >
    <Tip v-if="movable" :label="panels.dragToReorder">
      <span
        ref="handle"
        role="button"
        tabindex="0"
        data-slot="section-drag-handle"
        :aria-label="panels.moveItem({ name })"
        :class="styles.handle()"
      >
        <icon-lucide-grip-vertical class="pointer-events-none size-3" aria-hidden="true" />
      </span>
    </Tip>
    <slot />
  </div>
</template>
