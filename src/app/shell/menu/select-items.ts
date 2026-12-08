import type { EditorCommandId } from '@lawha/vue/editor/commands'

import type { AppMenuActionItem, AppMenuEntry } from '@/app/shell/menu/schema'

function command(id: EditorCommandId, label: string): AppMenuActionItem {
  return { id, label, command: id }
}

/**
 * Edit › Select Similar, Select Same and Select Only, as Illustrator's Select › Same and Figma's
 * Select matching layers; the labels are the native menu's English, which the commands translate.
 */
export const SELECT_MENU_ITEMS: AppMenuEntry[] = [
  {
    ...command('selection.selectSimilar', 'Select Similar'),
    palette: { keywords: ['matching layers', 'same', 'similar', 'select all text'] }
  },
  {
    id: 'select-same',
    label: 'Select Same',
    sub: [
      command('selection.selectSameType', 'Same Type'),
      command('selection.selectSameFont', 'Same Font'),
      command('selection.selectSameFontFace', 'Same Font and Weight'),
      command('selection.selectSameFontSize', 'Same Font and Size'),
      command('selection.selectSameFill', 'Same Fill'),
      command('selection.selectSameStroke', 'Same Stroke'),
      command('selection.selectSameTextStyle', 'Same Text Style'),
      command('selection.selectSameEffectStyle', 'Same Effect Style'),
      command('selection.selectSameComponent', 'Same Main Component'),
      command('selection.selectSameName', 'Same Name'),
      { type: 'separator' },
      command('selection.selectSimilarInParent', 'Only Inside the Parent Frame')
    ]
  },
  {
    id: 'select-only',
    label: 'Select Only',
    sub: [
      command('selection.selectOnlyAll', 'All Layers'),
      command('selection.selectOnlySame', 'Same Type as Selection'),
      command('selection.selectOnlyText', 'Text'),
      command('selection.selectOnlyShapes', 'Shapes'),
      command('selection.selectOnlyImages', 'Images'),
      command('selection.selectOnlyFrames', 'Frames'),
      command('selection.selectOnlyComponents', 'Components and Instances')
    ]
  }
]
