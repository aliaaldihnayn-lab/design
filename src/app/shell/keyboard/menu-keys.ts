import { matchKeyBindingPress, parseKeybinding } from 'tinykeys'

import { shortcutEvent } from '@/app/shell/keyboard/layout'

/**
 * How long after the page saw a key a native menu command with that key's shortcut still counts
 * as coming from it. On macOS WebKit hands the page every key first and passes it to the menu only
 * once the page answers that it did not handle it, so the command follows the key closely.
 */
export const MENU_KEY_WINDOW_MS = 1000

/**
 * Where a native menu command came from: a key the page already acted on (`handled`), a key the
 * page let through, as WebKit does on macOS for keys it does not handle (`key`), or a click, or a
 * key the page never saw (`click`).
 */
export type MenuCommandOrigin = 'handled' | 'key' | 'click'

type SeenKey = { event: KeyboardEvent; time: number }

function matchesBinding(event: KeyboardEvent, binding: string): boolean {
  const presses = parseKeybinding(binding)
  return presses.length === 1 && presses.every((press) => matchKeyBindingPress(event, press))
}

/**
 * Remembers the last key the page saw, so a native menu command that key sets off afterwards is
 * told apart from a click on the menu. The event is read when the command arrives, after every
 * listener ran, so whether the page prevented its default says whether the page handled it.
 */
export function createMenuKeyTracker(now: () => number = () => performance.now()) {
  let seen: SeenKey | null = null
  return {
    noteKeyDown(event: KeyboardEvent): void {
      seen = { event, time: now() }
    },
    /**
     * The origin of a menu command whose shortcut is `binding`, a tinykeys binding. A key counts
     * once: the next command with the same shortcut is a click.
     */
    origin(binding: string | undefined): MenuCommandOrigin {
      const key = seen
      if (!binding || !key || now() - key.time > MENU_KEY_WINDOW_MS) return 'click'
      if (!matchesBinding(shortcutEvent(key.event), binding)) return 'click'
      seen = null
      return key.event.defaultPrevented ? 'handled' : 'key'
    }
  }
}

export type MenuKeyTracker = ReturnType<typeof createMenuKeyTracker>

/** The app's tracker: `useKeyboard` feeds it every key, the native menu asks it. */
export const menuKeys = createMenuKeyTracker()
