<script setup lang="ts">
import { SplitterGroup, SplitterPanel, SplitterResizeHandle } from 'reka-ui'
import { tv } from 'tailwind-variants'
import { computed, ref, shallowRef, watchEffect } from 'vue'

import { useI18n, usePageMessages } from '@lawha/vue/i18n'
import { useFlatReorderDrag } from '@lawha/vue/shared/drag'
import { vTestId } from '@lawha/vue/testing'

import { useLayersFilter } from '@/app/editor/layers-filter/use'
import { sortByOrder, type FileSection, type SidebarTab } from '@/app/editor/panel-order/model'
import { moveOrderEntry, stepOrderEntry, usePanelOrder } from '@/app/editor/panel-order/use'
import LayersFilter from '@/components/layers-filter/LayersFilter.vue'
import PanelOrderMenu from '@/components/panel-order/PanelOrderMenu.vue'
import { useTabReorder } from '@/components/panel-order/useTabReorder'
import AppMenu from '@/components/shell/AppMenu.vue'
import Tip from '@/components/ui/overlay/Tip.vue'
import SegmentedControl from '@/components/ui/select/SegmentedControl.vue'
import reorderTheme from '@/theme/panel/reorder'
import splitterTheme from '@/theme/splitter'

import AssetsPanel from './assets-panel/AssetsPanel.vue'
import LayerTree from './LayerTree/LayerTree.vue'
import PagesPanel from './PagesPanel.vue'
import PublicationPanel from './publication/PublicationPanel.vue'

const { menu, panels } = useI18n()
const pageMessages = usePageMessages()
const activePanel = ref<SidebarTab>('file')
const panelOrder = usePanelOrder()
const panelLabels = computed<Record<SidebarTab, string>>(() => ({
  file: menu.value.file,
  assets: panels.value.assets,
  publication: pageMessages.value.publication
}))
const panelModel = computed({
  get: () => activePanel.value,
  set: (value: string) => {
    const tab = panelOrder.sidebarTabs.value.find((candidate) => candidate === value)
    if (tab) activePanel.value = tab
  }
})
/** The sidebar's tabs in the order the person gave them. */
const panelOptions = computed(() =>
  panelOrder.sidebarTabs.value.map((value) => ({ value, label: panelLabels.value[value] }))
)
const tabReorder = useTabReorder({
  list: { kind: 'sidebarTabs' },
  shown: () => panelOrder.sidebarTabs.value,
  label: (id) => panelOptions.value.find((option) => option.value === id)?.label ?? id
})

/** Alt+arrows on a focused segment move it; the segment's own arrows switch tabs. */
function onTabKeydown(event: KeyboardEvent) {
  const target = event.target instanceof Element ? event.target : null
  const id = target?.querySelector('[data-sidebar-tab]')?.getAttribute('data-sidebar-tab')
  if (id) tabReorder.onKeydown(event, id)
}

const reorderStyles = tv(reorderTheme)()
const fileSections = computed(() =>
  sortByOrder<FileSection>(['pages', 'layers'], panelOrder.fileSections.value)
)
const fileReorder = useFlatReorderDrag({
  items: () => fileSections.value.map((id) => ({ id })),
  onMove: (id, index) => moveOrderEntry({ kind: 'fileSections' }, fileSections.value, id, index)
})
const fileElements = { pages: shallowRef<HTMLElement>(), layers: shallowRef<HTMLElement>() }
const fileHandles = { pages: shallowRef<HTMLElement>(), layers: shallowRef<HTMLElement>() }
watchEffect(() => {
  for (const id of ['pages', 'layers'] as const) {
    fileReorder.setupItem(
      fileElements[id].value ?? null,
      () => ({ id }),
      fileHandles[id].value ?? null
    )
  }
})
function setFileElement(section: FileSection, element: unknown) {
  fileElements[section].value = element instanceof HTMLElement ? element : undefined
}
function setFileHandle(section: FileSection, element: unknown) {
  fileHandles[section].value = element instanceof HTMLElement ? element : undefined
}
function fileDrop(id: FileSection) {
  if (fileReorder.instructionTargetId.value !== id) return undefined
  const operation = fileReorder.instruction.value?.operation
  if (operation === 'reorder-before') return 'before'
  return operation === 'reorder-after' ? 'after' : undefined
}
function onFileHandleKeydown(event: KeyboardEvent, id: FileSection) {
  if (event.code !== 'ArrowUp' && event.code !== 'ArrowDown') return
  event.preventDefault()
  stepOrderEntry(
    { kind: 'fileSections' },
    fileSections.value,
    id,
    event.code === 'ArrowUp' ? -1 : 1
  )
}
const fileLabels = computed<Record<FileSection, string>>(() => ({
  pages: pageMessages.value.pages,
  layers: panels.value.layers
}))
const PANEL_TAB_TEST_IDS: Record<string, string> = {
  file: 'left-panel-layers-tab',
  assets: 'left-panel-assets-tab',
  publication: 'left-panel-publication-tab'
}
const panelTabsUI = { root: 'w-full' }
const splitterStyles = tv(splitterTheme)({ direction: 'vertical' })
const layersFilter = useLayersFilter()
/** Focuses the layer tree's first row; the tree sits in a list, so it is kept through a function ref. */
const focusLayerTree = shallowRef<(() => void) | null>(null)
function setLayerTree(instance: unknown) {
  focusLayerTree.value =
    instance && typeof instance === 'object' && 'focusFirstRow' in instance
      ? () => {
          if (typeof instance.focusFirstRow === 'function') instance.focusFirstRow()
        }
      : null
}
</script>

<template>
  <aside
    data-test-id="layers-panel"
    class="flex min-w-0 flex-1 flex-col overflow-hidden border-r border-border bg-panel"
    style="contain: paint layout style"
  >
    <AppMenu />
    <PanelOrderMenu>
      <div class="shrink-0 border-b border-border px-2 py-1.5" @keydown.capture="onTabKeydown">
        <SegmentedControl
          v-model="panelModel"
          :options="panelOptions"
          :label="panels.layers"
          :ui="panelTabsUI"
        >
          <template #option="{ option }">
            <span
              :ref="(el) => tabReorder.setup(el, option.value)"
              v-test-id="PANEL_TAB_TEST_IDS[option.value]"
              :data-sidebar-tab="option.value"
              v-bind="tabReorder.attrs(option.value)"
              :class="reorderStyles.tab({ class: 'relative truncate' })"
            >
              {{ option.label }}
            </span>
          </template>
        </SegmentedControl>
        <span aria-live="polite" :class="reorderStyles.live()">
          {{ tabReorder.announcement.value }}
        </span>
      </div>
    </PanelOrderMenu>
    <AssetsPanel v-if="activePanel === 'assets'" />
    <PublicationPanel v-else-if="activePanel === 'publication'" />
    <SplitterGroup
      v-else
      :key="fileSections[0]"
      direction="vertical"
      :auto-save-id="fileSections[0] === 'pages' ? 'layers-layout' : 'layers-layout-reordered'"
      class="flex-1 overflow-hidden"
    >
      <template v-for="(section, index) in fileSections" :key="section">
        <SplitterResizeHandle v-if="index > 0" :class="splitterStyles.handle()">
          <div :class="splitterStyles.divider()" />
        </SplitterResizeHandle>
        <SplitterPanel
          :default-size="section === 'pages' ? 30 : 70"
          :min-size="section === 'pages' ? 10 : 20"
          :max-size="section === 'pages' ? 60 : undefined"
          class="flex flex-col overflow-hidden"
        >
          <div
            :ref="(el) => setFileElement(section, el)"
            :data-file-section="section"
            :data-dragging="fileReorder.draggingId.value === section || undefined"
            :data-drop="fileDrop(section)"
            :class="reorderStyles.section({ class: 'flex min-h-0 flex-1 flex-col' })"
          >
            <Tip :label="panels.dragToReorder">
              <span
                :ref="(el) => setFileHandle(section, el)"
                role="button"
                tabindex="0"
                data-slot="section-drag-handle"
                :aria-label="panels.moveItem({ name: fileLabels[section] })"
                :class="reorderStyles.handle()"
                @keydown="onFileHandleKeydown($event, section)"
              >
                <icon-lucide-grip-vertical class="pointer-events-none size-3" aria-hidden="true" />
              </span>
            </Tip>
            <PagesPanel v-if="section === 'pages'" />
            <template v-else>
              <header
                data-test-id="layers-header"
                class="shrink-0 px-3 py-2 text-[11px] font-semibold text-surface"
              >
                {{ panels.layers }}
              </header>
              <LayersFilter :filter="layersFilter" @focus-tree="focusLayerTree?.()" />
              <LayerTree
                :ref="setLayerTree"
                data-test-id="layers-tree"
                :filter="layersFilter.treeFilter.value"
              />
            </template>
          </div>
        </SplitterPanel>
      </template>
    </SplitterGroup>
  </aside>
</template>
