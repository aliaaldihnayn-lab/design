import { SELECT_ONLY_COMMANDS, SELECT_SAME_COMMANDS } from '#vue/editor/commands/similar'
import type { EditorCommandId } from '#vue/editor/commands/types'
import type { useEditorCommands } from '#vue/editor/commands/use'
import type { MenuActionNode, MenuEntry, MenuSeparatorNode } from '#vue/editor/menu-model/types'
import type { useSelectionState } from '#vue/editor/selection-state/use'

type CommandMenuItem = ReturnType<typeof useEditorCommands>['menuItem']
type SelectionState = ReturnType<typeof useSelectionState>

type CanvasMenuCommand =
  | EditorCommandId
  | 'selection.componentAction'
  | 'selection.componentSetAction'
  | 'selection.instanceActions'
  | 'selection.iconActions'
  | 'selection.ungroupWhenGroup'
  | 'selection.moveToPageWhenAvailable'
  | 'selection.arrangeWhenAvailable'
  | 'selection.similarActions'

type CanvasMenuGroup = readonly CanvasMenuCommand[]

type CanvasMenuTranslations = {
  moveToPage: string
  autoArrange: string
  selectSame: string
  selectOnly: string
}

export type CanvasMenuOptions = {
  commandMenuItem: CommandMenuItem
  otherPages: ReturnType<typeof useEditorCommands>['otherPages']['value']
  moveSelectionToPage: ReturnType<typeof useEditorCommands>['moveSelectionToPage']
  selection: SelectionState
  t: CanvasMenuTranslations
}

const CANVAS_MENU_GROUPS = [
  ['selection.duplicate', 'selection.delete'],
  ['selection.similarActions'],
  [
    'selection.moveToPageWhenAvailable',
    'selection.bringForward',
    'selection.bringToFront',
    'selection.sendBackward',
    'selection.sendToBack'
  ],
  [
    'selection.group',
    'selection.frameSelection',
    'selection.ungroupWhenGroup',
    'selection.wrapInAutoLayout',
    'selection.toggleMask',
    'selection.flatten',
    'selection.outlineText',
    'selection.outlineStroke'
  ],
  [
    'selection.componentAction',
    'selection.componentSetAction',
    'selection.instanceActions',
    'selection.iconActions'
  ],
  ['selection.toggleVisibility', 'selection.toggleLock'],
  ['selection.flipHorizontal', 'selection.flipVertical'],
  ['selection.arrangeWhenAvailable']
] satisfies readonly CanvasMenuGroup[]

function separator(): MenuSeparatorNode {
  return { separator: true }
}

function moveToPageItem({ otherPages, moveSelectionToPage, selection, t }: CanvasMenuOptions) {
  if (!selection.hasSelection.value || otherPages.length === 0) return []
  const sub = otherPages.map((page) => ({
    label: page.name,
    action: () => moveSelectionToPage(page.id)
  }))
  return [{ label: t.moveToPage, sub } satisfies MenuActionNode]
}

/** The Auto Arrange layouts, in the groups every arrange menu shows them in. */
export const AUTO_ARRANGE_GROUPS = [
  ['selection.arrangeSpread', 'selection.arrangeCompact', 'selection.arrangePack'],
  [
    'selection.arrangeFlowDown',
    'selection.arrangeFlowRight',
    'selection.arrangeTreeDown',
    'selection.arrangeTreeRight',
    'selection.arrangeRadial',
    'selection.arrangeNetwork'
  ]
] satisfies readonly (readonly EditorCommandId[])[]

function arrangeItem({ commandMenuItem, selection, t }: CanvasMenuOptions): MenuEntry[] {
  if (!selection.canAutoArrange.value) return []
  const sub = AUTO_ARRANGE_GROUPS.flatMap((group, index) => [
    ...(index > 0 ? [separator()] : []),
    ...group.map((command) => commandMenuItem(command))
  ])
  return [{ label: t.autoArrange, sub } satisfies MenuActionNode]
}

function componentItems({ commandMenuItem, selection }: CanvasMenuOptions): MenuEntry[] {
  return [
    selection.isComponent.value
      ? commandMenuItem('selection.createInstance')
      : commandMenuItem('selection.createComponent'),
    ...(selection.canCreateSlot.value ? [commandMenuItem('selection.createSlot')] : [])
  ]
}

function componentSetItems({ commandMenuItem, selection }: CanvasMenuOptions): MenuEntry[] {
  return selection.canCreateComponentSet.value
    ? [commandMenuItem('selection.createComponentSet')]
    : []
}

function instanceItems({ commandMenuItem, selection }: CanvasMenuOptions): MenuEntry[] {
  return selection.isInstance.value
    ? [commandMenuItem('selection.goToMainComponent'), commandMenuItem('selection.detachInstance')]
    : []
}

function iconItems({ commandMenuItem, selection }: CanvasMenuOptions): MenuEntry[] {
  return selection.isIcon.value ? [commandMenuItem('selection.detachIcon')] : []
}

/**
 * Select Similar and the Select Same criteria, with the selection as the template, and Select
 * Only, which sets what the next marquee picks, as Illustrator's Select › Same and Figma's Select
 * matching layers offer them.
 */
export function similarMenuEntries(
  commandMenuItem: CommandMenuItem,
  t: Pick<CanvasMenuTranslations, 'selectSame' | 'selectOnly'>
): MenuEntry[] {
  const same = (Object.keys(SELECT_SAME_COMMANDS) as EditorCommandId[]).map((id) =>
    commandMenuItem(id)
  )
  const only = (Object.keys(SELECT_ONLY_COMMANDS) as EditorCommandId[]).map((id) =>
    commandMenuItem(id)
  )
  return [
    commandMenuItem('selection.selectSimilar'),
    {
      label: t.selectSame,
      sub: [...same, separator(), commandMenuItem('selection.selectSimilarInParent')]
    } satisfies MenuActionNode,
    { label: t.selectOnly, sub: only } satisfies MenuActionNode
  ]
}

function conditionalCommand(command: CanvasMenuCommand, options: CanvasMenuOptions): MenuEntry[] {
  switch (command) {
    case 'selection.moveToPageWhenAvailable':
      return moveToPageItem(options)
    case 'selection.arrangeWhenAvailable':
      return arrangeItem(options)
    case 'selection.componentAction':
      return componentItems(options)
    case 'selection.componentSetAction':
      return componentSetItems(options)
    case 'selection.instanceActions':
      return instanceItems(options)
    case 'selection.iconActions':
      return iconItems(options)
    case 'selection.similarActions':
      return options.selection.hasSelection.value
        ? similarMenuEntries(options.commandMenuItem, options.t)
        : []
    case 'selection.ungroupWhenGroup':
      return options.selection.isGroup.value ? [options.commandMenuItem('selection.ungroup')] : []
    default:
      return [options.commandMenuItem(command)]
  }
}

export function buildCanvasContextMenu(options: CanvasMenuOptions): MenuEntry[] {
  const entries: MenuEntry[] = []
  for (const group of CANVAS_MENU_GROUPS) {
    const groupEntries = group.flatMap((command) => conditionalCommand(command, options))
    if (groupEntries.length === 0) continue
    if (entries.length > 0) entries.push(separator())
    entries.push(...groupEntries)
  }
  return entries
}
