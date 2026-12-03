import { editorCommandMetadata } from './registry'
import { formatShortcut } from './shortcut'
import type { EditorCommand, EditorCommandId, EditorCommandMenuItem } from './types'

export function createEditorCommandActions(commands: Record<EditorCommandId, EditorCommand>) {
  function getCommand(id: EditorCommandId) {
    return commands[id]
  }

  function runCommand(id: EditorCommandId) {
    const command = commands[id]
    if (command.enabled.value) command.run()
  }

  function menuItem(
    id: EditorCommandId,
    shortcut = editorCommandMetadata(id).shortcut
  ): EditorCommandMenuItem {
    const command = getCommand(id)
    const checked = command.checked
    if (checked) {
      // A command that toggles a setting shows as a checkbox; checking it runs the command.
      return {
        id,
        label: command.label,
        shortcut: formatShortcut(shortcut),
        get disabled() {
          return !command.enabled.value
        },
        get checked() {
          return checked.value
        },
        action: () => runCommand(id),
        onCheckedChange: (value: boolean) => {
          if (value !== checked.value) runCommand(id)
        }
      }
    }
    return {
      id,
      label: command.label,
      shortcut: formatShortcut(shortcut),
      get disabled() {
        return !command.enabled.value
      },
      action: () => runCommand(id)
    }
  }

  return { getCommand, runCommand, menuItem }
}
