import type { Editor } from '@lawha/core'

import { bindClipboardNotifications } from '@/app/editor/clipboard/notifications'
import { bindArrangeNotifications } from '@/app/editor/selection/arrange'

/**
 * Shows the toasts an editor's own events call for: clipboard images it could not fetch, and
 * Arrange left undone inside an instance.
 */
export function bindEditorNotifications(editor: Editor): void {
  bindClipboardNotifications(editor)
  bindArrangeNotifications(editor)
}
