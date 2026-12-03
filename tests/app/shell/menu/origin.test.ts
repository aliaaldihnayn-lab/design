import { describe, expect, test } from 'bun:test'

import { createMenuKeyTracker } from '@/app/shell/keyboard/menu-keys'
import { nativeMenuCommandOrigin } from '@/app/shell/menu/origin'

describe('native menu command origin by platform', () => {
  test('on macOS and Windows a command the page saw no key for is a click', () => {
    expect(nativeMenuCommandOrigin('selection.bringForward', createMenuKeyTracker(), 'mac')).toBe(
      'click'
    )
    expect(nativeMenuCommandOrigin('selection.group', createMenuKeyTracker(), 'windows')).toBe(
      'click'
    )
  })

  // GTK runs menu accelerators before the web view sees the key, so the page cannot tell them apart.
  test('on Linux a command with a shortcut may be a key, so it waits for the canvas', () => {
    expect(nativeMenuCommandOrigin('selection.group', createMenuKeyTracker(), 'linux')).toBe('key')
    expect(nativeMenuCommandOrigin('variables', createMenuKeyTracker(), 'linux')).toBe('click')
  })
})
