import { describe, expect, test } from 'bun:test'

import { ref } from 'vue'

import type { EditorCommandId } from '@lawha/vue/editor/commands'

import { buildCanvasContextMenu } from '#vue/editor/menu-model/canvas'
import type { CanvasMenuOptions } from '#vue/editor/menu-model/canvas'

/** The canvas menu's command ids for a selection that is an icon or not. */
function menuIds(isIcon: boolean) {
  const menu = buildCanvasContextMenu({
    commandMenuItem: (id: EditorCommandId) => ({ id, label: id }),
    otherPages: [],
    moveSelectionToPage: (pageId: string) => pageId,
    selection: {
      hasSelection: ref(true),
      isGroup: ref(false),
      isComponent: ref(false),
      isInstance: ref(false),
      isIcon: ref(isIcon),
      canCreateComponentSet: ref(false),
      canCreateSlot: ref(false),
      canAutoArrange: ref(false)
    } as CanvasMenuOptions['selection'],
    t: {
      moveToPage: 'Move to page',
      autoArrange: 'Auto arrange',
      selectSame: 'Select same',
      selectOnly: 'Select only'
    }
  })
  return menu.flatMap((item) => (item.separator ? [] : [item.id]))
}

describe('canvas menu for icons', () => {
  test('offers Detach icon only for icons', () => {
    expect(menuIds(true)).toContain('selection.detachIcon')
    expect(menuIds(false)).not.toContain('selection.detachIcon')
  })
})

describe('canvas menu for similar layers', () => {
  test('offers Select similar, Select same, and Select only with a selection', () => {
    const menu = buildCanvasContextMenu({
      commandMenuItem: (id: EditorCommandId) => ({ id, label: id }),
      otherPages: [],
      moveSelectionToPage: (pageId: string) => pageId,
      selection: {
        hasSelection: ref(true),
        isGroup: ref(false),
        isComponent: ref(false),
        isInstance: ref(false),
        isIcon: ref(false),
        canCreateComponentSet: ref(false),
        canCreateSlot: ref(false),
        canAutoArrange: ref(false)
      } as CanvasMenuOptions['selection'],
      t: {
        moveToPage: 'Move to page',
        autoArrange: 'Auto arrange',
        selectSame: 'Select same',
        selectOnly: 'Select only'
      }
    })
    const same = menu.find((item) => !item.separator && item.label === 'Select same')
    const only = menu.find((item) => !item.separator && item.label === 'Select only')
    const ids = (entry: typeof same) =>
      entry && !entry.separator ? (entry.sub ?? []).flatMap((s) => (s.separator ? [] : [s.id])) : []
    expect(menu.some((item) => !item.separator && item.id === 'selection.selectSimilar')).toBe(true)
    expect(ids(same)).toContain('selection.selectSameType')
    expect(ids(same)).toContain('selection.selectSameFont')
    expect(ids(same)).toContain('selection.selectSimilarInParent')
    expect(ids(only)).toEqual([
      'selection.selectOnlyAll',
      'selection.selectOnlySame',
      'selection.selectOnlyText',
      'selection.selectOnlyShapes',
      'selection.selectOnlyImages',
      'selection.selectOnlyFrames',
      'selection.selectOnlyComponents'
    ])
  })
})
