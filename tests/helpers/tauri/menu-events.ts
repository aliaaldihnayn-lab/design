import type { Page } from '@playwright/test'
import * as v from 'valibot'

import type { TauriClipboardMock } from '#tests/helpers/tauri/clipboard-mock'

const listenArgsSchema = v.object({ event: v.string(), handler: v.number() })

/**
 * Sends `id` to the page as the desktop menu does, through every `menu-event` listener the page
 * registered with the mocked Tauri IPC (`installTauriClipboardMock`).
 */
export async function emitNativeMenuCommand(
  page: Page,
  ipc: TauriClipboardMock,
  id: string
): Promise<void> {
  const handlers = ipc.snapshot().writes.flatMap(({ cmd, args }) => {
    if (cmd !== 'plugin:event|listen') return []
    const parsed = v.safeParse(listenArgsSchema, args)
    return parsed.success && parsed.output.event === 'menu-event' ? [parsed.output.handler] : []
  })
  if (handlers.length === 0) throw new Error('The page listens to no native menu commands')
  await page.evaluate(
    ({ handlers, payload }) => {
      const internals: unknown = Reflect.get(window, '__TAURI_INTERNALS__')
      const callbacks: unknown =
        typeof internals === 'object' && internals ? Reflect.get(internals, 'callbacks') : null
      if (!(callbacks instanceof Map)) throw new Error('Tauri mock callbacks not found')
      for (const handler of handlers) {
        const callback: unknown = callbacks.get(handler)
        if (typeof callback === 'function') callback({ event: 'menu-event', id: handler, payload })
      }
    },
    { handlers, payload: id }
  )
}

const PLATFORMS = {
  mac: { platform: 'MacIntel', system: 'Macintosh; Intel Mac OS X 10_15_7' },
  windows: { platform: 'Win32', system: 'Windows NT 10.0; Win64; x64' }
} as const

/**
 * Makes the page report another desktop system, so shortcuts read as there: `$mod` is ⌘ on a
 * Mac and Ctrl on Windows, where WebView2's browser keys are kept from acting.
 */
export async function emulatePlatform(page: Page, system: keyof typeof PLATFORMS): Promise<void> {
  await page.addInitScript((target) => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => target.platform })
    const userAgent = navigator.userAgent.replace(/\(X11; Linux [^)]*\)/, `(${target.system})`)
    Object.defineProperty(Navigator.prototype, 'userAgent', { get: () => userAgent })
  }, PLATFORMS[system])
}
