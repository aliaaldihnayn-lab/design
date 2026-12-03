import { isCanvasTextInput } from '@lawha/vue/canvas/text-edit'
import type { EditorCommandId } from '@lawha/vue/editor/commands'

import type { EditorStore } from '@/app/editor/active-store'
import { isInputElement } from '@/app/shell/keyboard/focus'
import type { MenuCommandOrigin } from '@/app/shell/keyboard/menu-keys'
import { hasOpenDismissableLayer } from '@/app/shell/keyboard/overlay'

/**
 * Commands a focused text field carries out itself. As in VS Code's
 * `EditorOrNativeTextInputCommand`, `execCommand` is the one API that reaches a field's own
 * selection and undo history.
 */
const TEXT_FIELD_EDITS: Partial<Record<EditorCommandId, 'selectAll' | 'undo' | 'redo'>> = {
  'selection.selectAll': 'selectAll',
  'edit.undo': 'undo',
  'edit.redo': 'redo'
}

/** A text field in the page has focus; the canvas text editor types through its own textarea. */
export function textFieldFocused(): boolean {
  const active = document.activeElement
  return isInputElement(active) && !isCanvasTextInput(active)
}

/**
 * Runs a command against what has keyboard focus when it runs. A focused text field takes the
 * edits it has its own version of. A key typed in the field leaves the document and selection
 * alone, as keyboard shortcuts do, and view commands still run; a click on the menu acts on the
 * document whatever has focus, as it names its command.
 *
 * Entry points that keep the person's focus, the native menu, run commands through this. The
 * command palette and the in-app menu take focus themselves and act on the document.
 */
export function runFocusedCommand(
  store: EditorStore,
  runCommand: (id: EditorCommandId) => void,
  id: EditorCommandId,
  origin: MenuCommandOrigin = 'key'
): void {
  if (origin === 'handled') return
  if (id === 'selection.selectAll' && isCanvasTextInput(document.activeElement)) {
    store.textEditor?.selectAll()
    store.requestRender()
    return
  }
  const field = textFieldFocused()
  const edit = field ? TEXT_FIELD_EDITS[id] : undefined
  if (edit) {
    document.execCommand(edit)
    return
  }
  if (origin === 'key' && (hasOpenDismissableLayer() || (field && !id.startsWith('view.')))) return
  runCommand(id)
}

/**
 * Whether a key the page let through to the menu may act on the canvas: not while a text field
 * has focus or a dialog, menu, or popover is open, where the page's own shortcuts wait too.
 */
function keyReachesCanvas(): boolean {
  return !textFieldFocused() && !hasOpenDismissableLayer()
}

/**
 * An action on the canvas selection. A key typed in a text field leaves it alone, like the
 * commands above; a click on the menu runs it.
 */
export function onCanvasSelection(action: () => void): (origin?: MenuCommandOrigin) => void {
  return (origin = 'key') => {
    if (origin === 'handled') return
    if (origin === 'click' || keyReachesCanvas()) action()
  }
}
