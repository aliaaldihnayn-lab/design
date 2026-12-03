import { afterEach, expect, test } from 'bun:test'

import { parseKeybinding } from 'tinykeys'
import { effectScope } from 'vue'

import { menuKeys } from '@/app/shell/keyboard/menu-keys'
import { useNativeMenuEvents } from '@/app/shell/menu/native-events'

import { asDouble } from '#tests/helpers/doubles'
import { clearTauriMocks, installTauriMockWindow } from '#tests/helpers/tauri/mocks'

async function mockTauriEvents() {
  installTauriMockWindow()
  const { mockIPC } = await import('@tauri-apps/api/mocks')
  mockIPC(() => null, { shouldMockEvents: true })
  const { emit } = await import('@tauri-apps/api/event')
  return (id: string) => emit('menu-event', id)
}

function listenTwice() {
  const received: string[] = []
  const scope = effectScope()
  scope.run(() => {
    useNativeMenuEvents((id, origin) => received.push(`shell ${id} ${origin}`))
    useNativeMenuEvents((id, origin) => received.push(`editor ${id} ${origin}`))
  })
  return { received, stop: () => scope.stop() }
}

afterEach(async () => {
  await clearTauriMocks()
})

test('a menu click reaches every handler once, all told it was a click', async () => {
  const emitMenu = await mockTauriEvents()
  const { received, stop } = listenTwice()
  await new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

  await emitMenu('variables')

  expect(received).toEqual(['shell variables click', 'editor variables click'])
  stop()
})

test('a menu command the page already ran from its key reaches no handler', async () => {
  const emitMenu = await mockTauriEvents()
  const { received, stop } = listenTwice()
  await new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
  // ⌘ on macOS and Ctrl elsewhere, as tinykeys reads `$mod` for this platform.
  const [[[platformMod]]] = parseKeybinding('$mod+KeyA')

  menuKeys.noteKeyDown(
    asDouble<KeyboardEvent>({
      key: 'د',
      code: 'BracketRight',
      defaultPrevented: true,
      getModifierState: (modifier: string) => modifier === platformMod
    })
  )
  await emitMenu('selection.bringForward')

  expect(received).toEqual([])
  stop()
})
