import { useEventListener } from '@vueuse/core'
import { createKeybindingsHandler } from 'tinykeys'

/**
 * Keys WebView2 acts on as a browser would when the page leaves them alone: reload, history,
 * print, and find. In the desktop app on Windows they would reload the editor and lose unsaved
 * work, or open browser UI that has no place in it.
 */
export const WEBVIEW_BROWSER_KEYS = [
  'F5',
  'Shift+F5',
  'Control+F5',
  'Control+KeyR',
  'Control+Shift+KeyR',
  'BrowserRefresh',
  'Alt+ArrowLeft',
  'Alt+ArrowRight',
  'BrowserBack',
  'BrowserForward',
  'Control+KeyP',
  'Control+Shift+KeyP',
  'Control+KeyF',
  'Control+KeyG',
  'Control+Shift+KeyG',
  'F3',
  'Shift+F3',
  'Control+KeyU'
] as const

/**
 * Keeps WebView2's browser keys from acting. It listens after every other handler, on the window
 * as the key bubbles, so a key the app binds, such as Ctrl+R for Rename or Ctrl+G for Group, still
 * does that wherever the app wants it.
 */
export function blockWebViewBrowserKeys(target: Window = window): void {
  const handler = createKeybindingsHandler(
    Object.fromEntries(
      WEBVIEW_BROWSER_KEYS.map((keys) => [keys, (event: KeyboardEvent) => event.preventDefault()])
    )
  )
  useEventListener(target, 'keydown', (event) => {
    if (!event.defaultPrevented) handler(event)
  })
}
