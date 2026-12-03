import { shortcutPlatform, type ShortcutPlatform } from '@lawha/vue/editor/commands'

import {
  menuKeys,
  type MenuCommandOrigin,
  type MenuKeyTracker
} from '@/app/shell/keyboard/menu-keys'
import { appMenuShortcut, appMenuTinykeysShortcut } from '@/app/shell/menu/shortcut'

/**
 * Where the native menu command `id` came from. GTK runs a window's menu accelerators before the
 * focused web view sees the key, so on Linux a command that has a shortcut may be a key the page
 * never saw; it is treated as one, and waits while a text field has focus.
 */
export function nativeMenuCommandOrigin(
  id: string,
  tracker: MenuKeyTracker = menuKeys,
  platform: ShortcutPlatform = shortcutPlatform()
): MenuCommandOrigin {
  const origin = tracker.origin(appMenuTinykeysShortcut(id))
  if (origin === 'click' && platform === 'linux' && appMenuShortcut(id)) return 'key'
  return origin
}
