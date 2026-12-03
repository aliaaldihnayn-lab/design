import { computed } from 'vue'

import type { SelectOnlyFilter, SimilarCriterion } from '@lawha/core/layers/similar'

import type { EditorCommandMapOptions } from './context'
import type { EditorCommand, EditorCommandId } from './types'

/** Select Same: each command and the criteria it compares, in menu order. */
export const SELECT_SAME_COMMANDS = {
  'selection.selectSameType': ['type'],
  'selection.selectSameFont': ['font'],
  'selection.selectSameFontFace': ['font-face'],
  'selection.selectSameFontSize': ['font', 'font-size'],
  'selection.selectSameFill': ['fill'],
  'selection.selectSameStroke': ['stroke'],
  'selection.selectSameTextStyle': ['text-style'],
  'selection.selectSameEffectStyle': ['effect-style'],
  'selection.selectSameComponent': ['component'],
  'selection.selectSameName': ['name']
} as const satisfies Partial<Record<EditorCommandId, readonly SimilarCriterion[]>>

/** The marquee's Select Only choices, in menu order. */
export const SELECT_ONLY_COMMANDS = {
  'selection.selectOnlyAll': 'all',
  'selection.selectOnlySame': 'same',
  'selection.selectOnlyText': 'text',
  'selection.selectOnlyShapes': 'shapes',
  'selection.selectOnlyImages': 'images',
  'selection.selectOnlyFrames': 'frames',
  'selection.selectOnlyComponents': 'components'
} as const satisfies Partial<Record<EditorCommandId, SelectOnlyFilter>>

type SelectSameCommandId = keyof typeof SELECT_SAME_COMMANDS
type SelectOnlyCommandId = keyof typeof SELECT_ONLY_COMMANDS
export type SimilarCommandId =
  | SelectSameCommandId
  | SelectOnlyCommandId
  | 'selection.selectSimilar'
  | 'selection.selectSimilarInParent'

const SELECT_SAME_LABELS = {
  'selection.selectSameType': 'selectSameType',
  'selection.selectSameFont': 'selectSameFont',
  'selection.selectSameFontFace': 'selectSameFontFace',
  'selection.selectSameFontSize': 'selectSameFontSize',
  'selection.selectSameFill': 'selectSameFill',
  'selection.selectSameStroke': 'selectSameStroke',
  'selection.selectSameTextStyle': 'selectSameTextStyle',
  'selection.selectSameEffectStyle': 'selectSameEffectStyle',
  'selection.selectSameComponent': 'selectSameComponent',
  'selection.selectSameName': 'selectSameName'
} as const satisfies Record<SelectSameCommandId, string>

const SELECT_ONLY_LABELS = {
  'selection.selectOnlyAll': 'selectOnlyAll',
  'selection.selectOnlySame': 'selectOnlySame',
  'selection.selectOnlyText': 'selectOnlyText',
  'selection.selectOnlyShapes': 'selectOnlyShapes',
  'selection.selectOnlyImages': 'selectOnlyImages',
  'selection.selectOnlyFrames': 'selectOnlyFrames',
  'selection.selectOnlyComponents': 'selectOnlyComponents'
} as const satisfies Record<SelectOnlyCommandId, string>

/**
 * Select Same and Select Similar take the selection as the template; Select Only sets what a
 * marquee picks, and choosing the one already set goes back to every layer.
 */
export function createSimilarCommands({
  editor,
  selection,
  capabilities,
  messages: t
}: EditorCommandMapOptions): Record<SimilarCommandId, EditorCommand> {
  const sameCommands = Object.fromEntries(
    (Object.keys(SELECT_SAME_COMMANDS) as SelectSameCommandId[]).map((id) => {
      const criteria = SELECT_SAME_COMMANDS[id]
      const command: EditorCommand = {
        id,
        get label() {
          return t.value[SELECT_SAME_LABELS[id]]
        },
        enabled: capabilities.canSelectSame[criteria.at(-1) ?? 'type'],
        run: () => editor.selectSimilar(criteria)
      }
      return [id, command]
    })
  ) as Record<SelectSameCommandId, EditorCommand>

  const onlyCommands = Object.fromEntries(
    (Object.keys(SELECT_ONLY_COMMANDS) as SelectOnlyCommandId[]).map((id) => {
      const filter = SELECT_ONLY_COMMANDS[id]
      const checked = computed(() => editor.state.selectSimilar.only === filter)
      const command: EditorCommand = {
        id,
        get label() {
          return t.value[SELECT_ONLY_LABELS[id]]
        },
        enabled: computed(() => true),
        checked,
        run: () => editor.setMarqueeSelectOnly(checked.value ? 'all' : filter)
      }
      return [id, command]
    })
  ) as Record<SelectOnlyCommandId, EditorCommand>

  const inParent = computed(() => editor.state.selectSimilar.scope === 'parent')

  return {
    'selection.selectSimilar': {
      id: 'selection.selectSimilar',
      get label() {
        return t.value.selectSimilar
      },
      enabled: selection.hasSelection,
      run: () => editor.selectSimilar()
    },
    ...sameCommands,
    'selection.selectSimilarInParent': {
      id: 'selection.selectSimilarInParent',
      get label() {
        return t.value.selectSimilarInParent
      },
      enabled: computed(() => true),
      checked: inParent,
      run: () => editor.setSelectSimilarScope(inParent.value ? 'page' : 'parent')
    },
    ...onlyCommands
  }
}
