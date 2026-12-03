import { editorCommandMetadata, formatShortcut } from '@lawha/vue/editor/commands'

import type { AppMenuActionItem, AppMenuEntry } from '@/app/shell/menu/schema'
import { APP_MENU_SCHEMA } from '@/app/shell/menu/schema'

function isActionItem(entry: AppMenuEntry): entry is AppMenuActionItem {
  return !('type' in entry && entry.type === 'separator')
}

function findShortcutInEntries(entries: readonly AppMenuEntry[], id: string): string | undefined {
  for (const entry of entries) {
    if (!isActionItem(entry)) continue
    if (entry.id === id)
      return (
        entry.shortcut ??
        (entry.command ? editorCommandMetadata(entry.command).shortcut : undefined)
      )
    const shortcut = entry.sub ? findShortcutInEntries(entry.sub, id) : undefined
    if (shortcut) return shortcut
  }
  return undefined
}

export function appMenuShortcut(id: string): string | undefined {
  for (const group of APP_MENU_SCHEMA) {
    const shortcut = findShortcutInEntries(group.items, id)
    if (shortcut) return shortcut
  }
  return undefined
}

function normalizeShortcutToken(shortcut: string): string {
  return shortcut === '⌫'
    ? 'Backspace'
    : shortcut.replaceAll('↩', 'Enter').replaceAll('⇞', 'PageUp').replaceAll('⇟', 'PageDown')
}

/**
 * The physical key each punctuation and digit token sits on in the US layout. The registry matches
 * these by key code, so ⌘] stays on the same key when an Arabic layout types د there, and ⌘1 when
 * the digit row types Arabic-Indic digits.
 */
const KEY_CODES: Partial<Record<string, string>> = {
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  "'": 'Quote',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  '`': 'Backquote',
  '=': 'Equal',
  '-': 'Minus'
}

function tinykeysKey(key: string): string {
  if (/^[A-Z]$/.test(key)) return `Key${key}`
  if (/^\d$/.test(key)) return `Digit${key}`
  return KEY_CODES[key] ?? key
}

/** A letter becomes its key code, which the keyboard registry matches by layout (`shortcutCode`). */
export function shortcutTokenToTinykeys(shortcut: string | undefined): string | undefined {
  if (!shortcut) return undefined
  const parts = normalizeShortcutToken(shortcut).split('+')
  // A lone `+` token would split into empty parts; no shortcut in the schema uses one.
  const key = parts.pop() ?? ''
  const modifiers = parts.map(
    (modifier) =>
      ({ MOD: '$mod', CTRL: 'Control', SHIFT: 'Shift', ALT: 'Alt' })[modifier] ?? modifier
  )
  return [...modifiers, tinykeysKey(key)].join('+')
}

export function shortcutTokenToAccelerator(shortcut: string | undefined): string | undefined {
  return shortcut
    ? normalizeShortcutToken(shortcut)
        .replaceAll('MOD', 'CmdOrCtrl')
        .replaceAll('CTRL', 'Ctrl')
        .replaceAll('SHIFT', 'Shift')
        .replaceAll('ALT', 'Alt')
    : undefined
}

export function appMenuShortcutLabel(id: string): string | undefined {
  return formatShortcut(appMenuShortcut(id))
}

export function appMenuTinykeysShortcut(id: string): string | undefined {
  return shortcutTokenToTinykeys(appMenuShortcut(id))
}

export function appMenuAccelerator(id: string): string | undefined {
  return shortcutTokenToAccelerator(appMenuShortcut(id))
}
