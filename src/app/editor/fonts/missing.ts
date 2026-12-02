import { ref } from 'vue'

import { fontReplacementSuggestions, type DocumentFontFaceStatus } from '@lawha/core/text'

import { useEditorStore } from '@/app/editor/active-store'

/** Whether the Missing fonts dialog is open, and the family it opened on, if any. */
export const missingFontsDialogOpen = ref(false)
export const missingFontsDialogFamily = ref<string | null>(null)

/** Opens the Missing fonts dialog, on one family's row when given. */
export function openMissingFontsDialog(family?: string): void {
  missingFontsDialogFamily.value = family ?? null
  missingFontsDialogOpen.value = true
}

/** What the font status says happened to a face, for its message. */
export type FontStatusMessage =
  | { kind: 'matched'; installed: string }
  | { kind: 'nearest-weight'; installed: string }
  | { kind: 'downloaded'; family: string; provider: string }
  | { kind: 'downloaded-from'; provider: string }
  | { kind: 'cached' }
  | { kind: 'not-free'; family: string; substitute: string }
  | { kind: 'substituted'; family: string; substitute: string }
  | { kind: 'unresolved'; family: string }

/**
 * What happened to a face, from its status: drawn by another spelling of an installed family,
 * downloaded, drawn by an open font because no free source has it, or missing. Null for a face
 * drawn in its own installed or bundled font, which needs no word.
 */
export function fontStatusMessage(
  face: DocumentFontFaceStatus,
  providerLabel: (provider: string) => string
): FontStatusMessage | null {
  const { resolution } = face
  if (face.status === 'unresolved') return { kind: 'unresolved', family: face.family }
  if (resolution?.kind === 'installed') {
    return resolution.sameFace
      ? { kind: 'matched', installed: resolution.family }
      : { kind: 'nearest-weight', installed: resolution.family }
  }
  if (resolution?.kind === 'downloaded') {
    return {
      kind: 'downloaded',
      family: resolution.family,
      provider: providerLabel(resolution.provider)
    }
  }
  if (face.status === 'substituted') {
    const substitute = face.substituteFamily ?? ''
    return resolution?.kind === 'substituted' && resolution.reason === 'not-free'
      ? { kind: 'not-free', family: face.family, substitute }
      : { kind: 'substituted', family: face.family, substitute }
  }
  if (face.source === 'cache') return { kind: 'cached' }
  if (face.source && !['local', 'bundled', 'registered', 'fallback'].includes(face.source)) {
    return { kind: 'downloaded-from', provider: providerLabel(face.source) }
  }
  return null
}

/** Families to replace a face's family with, likeliest first. */
export function replacementSuggestions(face: DocumentFontFaceStatus): string[] {
  return fontReplacementSuggestions(face.family, face.style)
}

/** Replaces a family across the document in the active editor, as one undo step. */
export function useFontReplacement() {
  const store = useEditorStore()
  const replacing = ref<string | null>(null)

  async function replace(from: string, to: string) {
    if (replacing.value || !to || from === to) return null
    replacing.value = from
    try {
      return await store.replaceFont({ from, to })
    } finally {
      replacing.value = null
    }
  }

  return { replacing, replace }
}
