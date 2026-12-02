import type { FontMatchKind } from '#core/text/font/match'
import type { WebFontProviderId } from '#core/text/web-font/resolver'

export interface FontInfo {
  family: string
  fullName: string
  style: string
  postscriptName: string
}

export type LocalFontAccessState = 'unsupported' | 'prompt' | 'granted' | 'denied'
export type FontFamilySource = 'local' | 'bundled' | 'fallback' | WebFontProviderId
/** Where a loaded face came from; `stand-in` is an open font drawn in a missing family's place. */
export type FontLoadedSource = FontFamilySource | 'cache' | 'registered' | 'stand-in'

/**
 * How a face the document names came to be drawn when not by that very name: an installed font
 * that spells it otherwise, a family downloaded from a provider, or an open font drawn in place
 * of one nobody may ship. The document keeps the name it gave.
 */
export type FontResolution =
  | {
      kind: 'installed'
      /** The installed family and face that drew it. */
      family: string
      style: string
      match: FontMatchKind
      /** Whether that face has the weight and slant asked for, not only the nearest. */
      sameFace: boolean
    }
  | { kind: 'downloaded'; family: string; style: string; provider: WebFontProviderId }
  | {
      kind: 'substituted'
      /** The open family drawn in its place. */
      family: string
      /** Why: no free source has the family, or nothing could be loaded. */
      reason: 'not-free' | 'unavailable'
    }

export interface FontFamilyOption {
  family: string
  source: FontFamilySource
}

export interface DownloadedFontCache {
  read(family: string, style: string, characters?: string): Promise<ArrayBuffer | null>
  write(family: string, style: string, data: ArrayBuffer, characters?: string): Promise<void>
}

export type HostFontLoader = (family: string, style: string) => Promise<ArrayBuffer | null>

/** Why an installed face could not be loaded, when the host can tell. */
export type FontUnavailableReason = 'unsupported-format'

/** Thrown by a {@link HostFontLoader} for an installed face whose outlines cannot be drawn. */
export class UnsupportedFontFormatError extends Error {
  readonly reason: FontUnavailableReason = 'unsupported-format'

  constructor(family: string, style: string) {
    super(`Font outlines are in an unsupported format: ${family} ${style}`)
    this.name = 'UnsupportedFontFormatError'
  }
}
