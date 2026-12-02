import type { ArrangeRefusal, Editor } from '@lawha/core'
import type { EditorCommandId } from '@lawha/vue/editor/commands'
import { commandMessages } from '@lawha/vue/i18n'

import { notificationMessages } from '@/app/i18n/notifications'
import { toast } from '@/app/shell/ui'

type ArrangeCommandId = Extract<
  EditorCommandId,
  | 'selection.bringForward'
  | 'selection.sendBackward'
  | 'selection.bringToFront'
  | 'selection.sendToBack'
>

type ArrangeEditor = Pick<Editor, 'bringForward' | 'sendBackward' | 'bringToFront' | 'sendToBack'>
type RefusalEditor = Pick<
  Editor,
  'graph' | 'select' | 'goToMainComponent' | 'detachInstance' | 'onEditorEvent'
>

const ARRANGE_ACTIONS: Record<ArrangeCommandId, (editor: ArrangeEditor) => void> = {
  'selection.bringForward': (editor) => editor.bringForward(),
  'selection.sendBackward': (editor) => editor.sendBackward(),
  'selection.bringToFront': (editor) => editor.bringToFront(),
  'selection.sendToBack': (editor) => editor.sendToBack()
}

export function isArrangeCommand(id: string): id is ArrangeCommandId {
  return id in ARRANGE_ACTIONS
}

/**
 * Runs Arrange on the selection even when its menu items are off because every selected layer is
 * an instance's own: the key still answers, with the reason and a way forward.
 */
export function runArrange(editor: ArrangeEditor, id: ArrangeCommandId): void {
  ARRANGE_ACTIONS[id](editor)
}

/** Says why Arrange left an instance's own layer in place, offering its two ways forward. */
export function notifyArrangeRefused(editor: RefusalEditor, { instanceId }: ArrangeRefusal): void {
  const instance = editor.graph.getNode(instanceId)
  if (!instance) return
  const component = editor.graph.getMainComponent(instanceId)
  const commands = commandMessages.get()
  const withInstance = (action: () => void) => () => {
    if (!editor.graph.getNode(instanceId)) return
    editor.select([instanceId])
    action()
  }
  toast.warning(
    notificationMessages
      .get()
      .arrangeInsideInstance({ component: component?.name ?? instance.name }),
    {
      label: commands.goToMainComponent,
      run: withInstance(() => void editor.goToMainComponent())
    },
    { label: commands.detachInstance, run: withInstance(() => editor.detachInstance()) }
  )
}

export function bindArrangeNotifications(editor: RefusalEditor) {
  return editor.onEditorEvent('arrange:refused', (refusal) => notifyArrangeRefused(editor, refusal))
}
