import { describe, expect, test } from 'bun:test'

import {
  defaultSectionOrder,
  isCustomOrder,
  moveInOrder,
  normalizeOrder,
  normalizePanelOrder,
  resolvedOrder,
  SECTION_TABS,
  sortByOrder,
  stepInOrder
} from '@/app/editor/panel-order/model'
import { PANEL_SECTION_TABS, PROPERTIES_TABS } from '@/app/editor/properties-panel/tabs'
import { parseAppPreferences } from '@/app/settings/preferences/store'

describe('panel order', () => {
  test('each tab orders only its own sections, and every movable section is in exactly one', () => {
    const seen = SECTION_TABS.flatMap((tab) => {
      const order = defaultSectionOrder(tab)
      for (const id of order) expect(PANEL_SECTION_TABS[id]).toBe(tab)
      return order
    })
    expect(new Set(seen).size).toBe(seen.length)
    expect(seen).not.toContain('header')
  })

  test('a stored order drops unknown and repeated ids and places missing ones by default', () => {
    const defaults = ['a', 'b', 'c', 'd'] as const
    expect(normalizeOrder(['c', 'ghost', 'a', 'c', 7], defaults)).toEqual(['c', 'a', 'b', 'd'])
    // A section added in a later release lands after its default neighbour.
    expect(normalizeOrder(['d', 'a', 'b'], defaults)).toEqual(['d', 'a', 'b', 'c'])
  })

  test('an order equal to the default is stored as no order', () => {
    expect(normalizeOrder(['a', 'b'], ['a', 'b'])).toEqual([])
    expect(normalizeOrder([], ['a', 'b'])).toEqual([])
  })

  test('a section stored under another tab never moves there', () => {
    const order = normalizePanelOrder({
      sections: { design: ['prototype', 'fill', 'position'], export: 'not a list' }
    })
    const design = order.sections.design ?? []
    expect(design.indexOf('fill')).toBeLessThan(design.indexOf('position'))
    expect(design).not.toContain('prototype')
    expect(order.sections.export).toBeUndefined()
  })

  test('moving among the shown entries keeps hidden ones in place', () => {
    const order = ['a', 'b', 'c', 'd', 'e']
    expect(moveInOrder(order, ['b', 'd', 'e'], 'e', 0)).toEqual(['a', 'e', 'b', 'c', 'd'])
    expect(moveInOrder(order, ['b', 'd', 'e'], 'b', 2)).toEqual(['a', 'c', 'd', 'e', 'b'])
    expect(stepInOrder(order, ['b', 'd'], 'd', -1)).toEqual(['a', 'd', 'b', 'c', 'e'])
    expect(stepInOrder(order, ['b', 'd'], 'b', -1)).toEqual(order)
  })

  test('sorting follows the order and keeps unlisted items after it', () => {
    expect(sortByOrder(['x', 'b', 'a'], ['a', 'b'])).toEqual(['a', 'b', 'x'])
  })

  test('preferences read a broken panel order as the default and a valid one as stored', () => {
    expect(parseAppPreferences({ panels: 'nope' }).panels).toEqual({
      propertiesTabs: [],
      sections: {},
      sidebarTabs: [],
      fileSections: []
    })
    const stored = parseAppPreferences({
      panels: { propertiesTabs: ['ai', 'retired-tab', 'design'], sidebarTabs: ['assets', 'file'] }
    }).panels
    expect(stored.propertiesTabs[0]).toBe('ai')
    expect(resolvedOrder(stored.propertiesTabs, PROPERTIES_TABS)).toHaveLength(
      PROPERTIES_TABS.length
    )
    expect(stored.sidebarTabs).toEqual(['assets', 'file', 'publication'])
    expect(isCustomOrder(stored)).toBe(true)
    expect(isCustomOrder(parseAppPreferences({}).panels)).toBe(false)
  })
})
