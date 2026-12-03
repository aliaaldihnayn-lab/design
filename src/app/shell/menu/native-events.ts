import { listen } from '@tauri-apps/api/event'
import { tryOnScopeDispose } from '@vueuse/core'

import type { MenuCommandOrigin } from '@/app/shell/keyboard/menu-keys'
import { nativeMenuCommandOrigin } from '@/app/shell/menu/origin'

type NativeMenuHandler = (id: string, origin: Exclude<MenuCommandOrigin, 'handled'>) => void

const handlers = new Set<NativeMenuHandler>()
let stopListening: Promise<() => void> | null = null

/**
 * Hands one native menu command to every handler. Its origin is worked out once, since asking
 * uses up the key it came from; a command whose key the page already acted on is dropped, so a
 * shortcut runs once whichever of the page and the menu sees it.
 */
export function dispatchNativeMenuCommand(id: string): void {
  const origin = nativeMenuCommandOrigin(id)
  if (origin === 'handled') return
  for (const handler of handlers) handler(id, origin)
}

/** Calls `handler` with each native menu command and where it came from, for the current scope. */
export function useNativeMenuEvents(handler: NativeMenuHandler): void {
  handlers.add(handler)
  stopListening ??= listen<string>('menu-event', (event) =>
    dispatchNativeMenuCommand(event.payload)
  )

  tryOnScopeDispose(() => {
    handlers.delete(handler)
    if (handlers.size > 0 || !stopListening) return
    const stop = stopListening
    stopListening = null
    void stop.then((unlisten) => unlisten())
  })
}
