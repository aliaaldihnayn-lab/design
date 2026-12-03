import type { EditorCommandMapOptions } from './context'
import { createEditCommands } from './edit'
import { createSelectionCommands } from './selection'
import { createSimilarCommands } from './similar'
import type { EditorCommand, EditorCommandId } from './types'
import { createViewCommands } from './view'

export function createEditorCommandMap(
  options: EditorCommandMapOptions
): Record<EditorCommandId, EditorCommand> {
  return {
    ...createEditCommands(options),
    ...createSelectionCommands(options),
    ...createSimilarCommands(options),
    ...createViewCommands(options)
  }
}
