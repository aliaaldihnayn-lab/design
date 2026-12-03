import { uniq } from 'es-toolkit'

import {
  PANEL_SECTION_TABS,
  PROPERTIES_TABS,
  type PanelSection,
  type PropertiesTab,
  type SectionTab
} from '@/app/editor/properties-panel/tabs'

/** The left sidebar's tabs: the file (pages and layers), assets, and publication. */
export const SIDEBAR_TABS = ['file', 'assets', 'publication'] as const
export type SidebarTab = (typeof SIDEBAR_TABS)[number]

/** The two lists the sidebar's File tab stacks. */
export const FILE_SECTIONS = ['pages', 'layers'] as const
export type FileSection = (typeof FILE_SECTIONS)[number]

export const SECTION_TABS = [
  'design',
  'prototype',
  'adapt',
  'system',
  'export'
] as const satisfies readonly SectionTab[]

/** Sections that keep their place: the selection's header names what the panel shows. */
const PINNED_SECTIONS: ReadonlySet<string> = new Set(['header', 'framePresets'])

/**
 * The order a person gave the panels, each list empty while it is the default. Sections are
 * ordered within the one tab that draws them, so reordering never moves one to another tab.
 */
export interface PanelOrder {
  propertiesTabs: PropertiesTab[]
  sections: Partial<Record<SectionTab, PanelSection[]>>
  sidebarTabs: SidebarTab[]
  fileSections: FileSection[]
}

export const DEFAULT_PANEL_ORDER: Readonly<PanelOrder> = {
  propertiesTabs: [],
  sections: {},
  sidebarTabs: [],
  fileSections: []
}

/** The sections a tab draws that a person may move, in the order the panel draws them. */
export function defaultSectionOrder(tab: SectionTab): PanelSection[] {
  return Object.entries(PANEL_SECTION_TABS).flatMap(([id, owner]) =>
    owner === tab && isMovableSection(id) ? [id] : []
  )
}

function isMovableSection(id: string): id is PanelSection {
  return Object.hasOwn(PANEL_SECTION_TABS, id) && !PINNED_SECTIONS.has(id)
}

export function isPinnedSection(id: PanelSection): boolean {
  return PINNED_SECTIONS.has(id)
}

/**
 * Reads a stored order against the default one: unknown and repeated entries are dropped, and an
 * entry the stored order lacks, such as a section added in a later release, goes after the entries
 * that precede it in the default order. An order equal to the default is stored as empty.
 */
export function normalizeOrder<T extends string>(
  stored: readonly unknown[],
  defaults: readonly T[]
): T[] {
  const known = uniq(stored.flatMap((entry) => defaults.find((value) => value === entry) ?? []))
  if (known.length === 0) return []
  for (const [index, entry] of defaults.entries()) {
    if (known.includes(entry)) continue
    // After whichever of its default predecessors sits last, so it never lands between them.
    const at = Math.max(-1, ...defaults.slice(0, index).map((value) => known.indexOf(value)))
    known.splice(at + 1, 0, entry)
  }
  return known.every((entry, index) => entry === defaults[index]) ? [] : known
}

/** An order as stored or about to be, before its entries are checked. */
export interface StoredPanelOrder {
  propertiesTabs?: readonly unknown[]
  sections?: Readonly<Record<string, unknown>>
  sidebarTabs?: readonly unknown[]
  fileSections?: readonly unknown[]
}

/** Reads every list of a stored order, keeping what is valid. */
export function normalizePanelOrder(stored: StoredPanelOrder): PanelOrder {
  const sections: Partial<Record<SectionTab, PanelSection[]>> = {}
  for (const tab of SECTION_TABS) {
    const list = stored.sections?.[tab]
    const order = Array.isArray(list) ? normalizeOrder(list, defaultSectionOrder(tab)) : []
    if (order.length > 0) sections[tab] = order
  }
  return {
    propertiesTabs: normalizeOrder(stored.propertiesTabs ?? [], PROPERTIES_TABS),
    sections,
    sidebarTabs: normalizeOrder(stored.sidebarTabs ?? [], SIDEBAR_TABS),
    fileSections: normalizeOrder(stored.fileSections ?? [], FILE_SECTIONS)
  }
}

/** The order in effect: the stored one, or the default while none is stored. */
export function resolvedOrder<T extends string>(stored: readonly T[], defaults: readonly T[]): T[] {
  return stored.length > 0 ? [...stored] : [...defaults]
}

/** `items` sorted by `order`; items it does not list keep their place after those it does. */
export function sortByOrder<T>(items: readonly T[], order: readonly T[]): T[] {
  const rank = (item: T) => {
    const index = order.indexOf(item)
    return index === -1 ? order.length : index
  }
  return items.toSorted((a, b) => rank(a) - rank(b))
}

/**
 * Moves `id` to `index` among the `shown` entries, which may be fewer than the whole order, as a
 * tab shows only the sections its selection has. Entries not shown keep their places around it.
 */
export function moveInOrder<T>(
  order: readonly T[],
  shown: readonly T[],
  id: T,
  index: number
): T[] {
  const others = shown.filter((entry) => entry !== id)
  if (!order.includes(id) || others.length === 0) return [...order]
  const target = Math.max(0, Math.min(index, others.length))
  const next = order.filter((entry) => entry !== id)
  const anchor = others[target]
  if (anchor !== undefined) next.splice(next.indexOf(anchor), 0, id)
  else next.splice(next.indexOf(others[others.length - 1]) + 1, 0, id)
  return next
}

/** Moves `id` one place up (-1) or down (1) among the `shown` entries, as the keyboard does. */
export function stepInOrder<T>(order: readonly T[], shown: readonly T[], id: T, step: -1 | 1): T[] {
  const from = shown.indexOf(id)
  if (from === -1 || from + step < 0 || from + step >= shown.length) return [...order]
  return moveInOrder(order, shown, id, from + step)
}

/** Whether a stored order differs from the default anywhere, so Reset order has work to do. */
export function isCustomOrder(order: PanelOrder): boolean {
  return (
    order.propertiesTabs.length > 0 ||
    order.sidebarTabs.length > 0 ||
    order.fileSections.length > 0 ||
    Object.values(order.sections).some((list) => list.length > 0)
  )
}
