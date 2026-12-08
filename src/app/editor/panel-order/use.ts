import { computed } from 'vue'

import {
  PROPERTIES_TABS,
  type PanelSection,
  type PropertiesTab,
  type SectionTab
} from '@/app/editor/properties-panel/tabs'
import { appPreferences, updatePanelOrder } from '@/app/settings/preferences/store'

import {
  DEFAULT_PANEL_ORDER,
  defaultSectionOrder,
  FILE_SECTIONS,
  isCustomOrder,
  moveInOrder,
  resolvedOrder,
  SIDEBAR_TABS,
  stepInOrder,
  type FileSection,
  type StoredPanelOrder,
  type SidebarTab
} from './model'

/** Which list a move changes. */
export type OrderList =
  | { kind: 'propertiesTabs' }
  | { kind: 'sections'; tab: SectionTab }
  | { kind: 'sidebarTabs' }
  | { kind: 'fileSections' }

const order = computed(() => appPreferences.value.panels)

function current(list: OrderList): string[] {
  const panels = order.value
  if (list.kind === 'propertiesTabs') return resolvedOrder(panels.propertiesTabs, PROPERTIES_TABS)
  if (list.kind === 'sidebarTabs') return resolvedOrder(panels.sidebarTabs, SIDEBAR_TABS)
  if (list.kind === 'fileSections') return resolvedOrder(panels.fileSections, FILE_SECTIONS)
  return resolvedOrder(panels.sections[list.tab] ?? [], defaultSectionOrder(list.tab))
}

function store(list: OrderList, next: string[]): void {
  const panels: StoredPanelOrder = {
    ...order.value,
    sections: { ...order.value.sections }
  }
  if (list.kind === 'sections') panels.sections = { ...panels.sections, [list.tab]: next }
  else panels[list.kind] = next
  updatePanelOrder(panels)
}

/** Moves `id` to `index` among the `shown` entries of a list and keeps the order. */
export function moveOrderEntry(
  list: OrderList,
  shown: readonly string[],
  id: string,
  index: number
): void {
  store(list, moveInOrder(current(list), shown, id, index))
}

/** Moves `id` one place among the `shown` entries, as Alt+arrow keys do. */
export function stepOrderEntry(
  list: OrderList,
  shown: readonly string[],
  id: string,
  step: -1 | 1
): void {
  store(list, stepInOrder(current(list), shown, id, step))
}

/** Puts every panel back in its default order. */
export function resetPanelOrder(): void {
  updatePanelOrder(structuredClone(DEFAULT_PANEL_ORDER))
}

/** The panels' order in effect; stored in preferences, so it follows into every open window. */
export function usePanelOrder() {
  return {
    propertiesTabs: computed<PropertiesTab[]>(() =>
      resolvedOrder(order.value.propertiesTabs, PROPERTIES_TABS)
    ),
    sidebarTabs: computed<SidebarTab[]>(() => resolvedOrder(order.value.sidebarTabs, SIDEBAR_TABS)),
    fileSections: computed<FileSection[]>(() =>
      resolvedOrder(order.value.fileSections, FILE_SECTIONS)
    ),
    sections: (tab: SectionTab): PanelSection[] =>
      resolvedOrder(order.value.sections[tab] ?? [], defaultSectionOrder(tab)),
    customized: computed(() => isCustomOrder(order.value)),
    /** Whether the tab row keeps a person's order, which then also decides what overflows. */
    customTabs: computed(() => order.value.propertiesTabs.length > 0)
  }
}
