import { describe, expect, test } from 'bun:test'

import { createMenuKeyTracker, MENU_KEY_WINDOW_MS } from '@/app/shell/keyboard/menu-keys'

import { asDouble } from '#tests/helpers/doubles'

type KeyInit = {
  key: string
  code: string
  modifiers?: string[]
  defaultPrevented?: boolean
}

/** A keydown as the page sees it; `defaultPrevented` says whether a page listener handled it. */
function keyDown({ key, code, modifiers = [], defaultPrevented = false }: KeyInit) {
  return asDouble<KeyboardEvent>({
    key,
    code,
    defaultPrevented,
    getModifierState: (modifier: string) => modifiers.includes(modifier)
  })
}

function clock() {
  let time = 0
  return { now: () => time, advance: (ms: number) => (time += ms) }
}

describe('native menu command origin', () => {
  test('a command after a key the page handled is that key, already acted on', () => {
    const tracker = createMenuKeyTracker(clock().now)
    tracker.noteKeyDown(
      keyDown({ key: ']', code: 'BracketRight', modifiers: ['Control'], defaultPrevented: true })
    )
    expect(tracker.origin('Control+BracketRight')).toBe('handled')
  })

  test('a key counts once, so the next command with its shortcut is a click', () => {
    const tracker = createMenuKeyTracker(clock().now)
    tracker.noteKeyDown(
      keyDown({ key: ']', code: 'BracketRight', modifiers: ['Control'], defaultPrevented: true })
    )
    tracker.origin('Control+BracketRight')
    expect(tracker.origin('Control+BracketRight')).toBe('click')
  })

  test('a key the page let through reaches the menu as a key', () => {
    const tracker = createMenuKeyTracker(clock().now)
    tracker.noteKeyDown(keyDown({ key: 'z', code: 'KeyZ', modifiers: ['Control'] }))
    expect(tracker.origin('Control+KeyZ')).toBe('key')
  })

  test('the Arabic layout matches by key position: د on the ] key is ]', () => {
    const tracker = createMenuKeyTracker(clock().now)
    tracker.noteKeyDown(keyDown({ key: 'د', code: 'BracketRight', defaultPrevented: true }))
    expect(tracker.origin('BracketRight')).toBe('handled')
  })

  test('a command another key could not set off is a click', () => {
    const tracker = createMenuKeyTracker(clock().now)
    tracker.noteKeyDown(
      keyDown({ key: '[', code: 'BracketLeft', modifiers: ['Control'], defaultPrevented: true })
    )
    expect(tracker.origin('Control+BracketRight')).toBe('click')
    // A plain ] is not ⌘], and the other way round.
    expect(tracker.origin('BracketLeft')).toBe('click')
  })

  test('a command long after the key, or one with no shortcut, is a click', () => {
    const time = clock()
    const tracker = createMenuKeyTracker(time.now)
    tracker.noteKeyDown(
      keyDown({ key: 'g', code: 'KeyG', modifiers: ['Control'], defaultPrevented: true })
    )
    expect(tracker.origin(undefined)).toBe('click')
    time.advance(MENU_KEY_WINDOW_MS + 1)
    expect(tracker.origin('Control+KeyG')).toBe('click')
  })
})
