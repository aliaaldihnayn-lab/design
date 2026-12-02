import { count, params } from '@nanostores/i18n'

import { i18n } from '#vue/i18n/create'

export const fontsMessageDefaults = {
  settingsTitle: 'Font settings',
  issueFound: '1 font face is unavailable or substituted',
  issuesFound: params('{count} font faces are unavailable or substituted'),
  selectAffectedLayers: 'Select layers',
  retry: 'Retry fonts',
  retrying: 'Retrying…',
  expandIssues: 'Show font issues',
  collapseIssues: 'Hide font issues',
  noSubstitute: 'no substitute available',
  unsupportedFormatShort: 'unsupported format',
  unsupportedFormat: 'Installed, but in a format Lawha can’t draw yet',
  affectedLayer: '1 affected layer',
  affectedLayerCount: params('{count} affected layers'),
  settingsDesktopDescription:
    'Access system fonts, online providers, fallback packs, and cached downloads.',
  settingsBrowserDescription:
    'Allow browser access to local fonts and manage online font providers.',
  localFonts: 'Local fonts',
  onlineFonts: 'Online fonts',
  downloadedCache: 'Downloaded cache',
  cachedFontCount: count({ one: '{count} font', many: '{count} fonts' }),
  systemFontAccess: 'System font access',
  systemFontsAvailable: 'System fonts are available.',
  allowBrowserFontAccess: 'Allow browser font access when system fonts are missing.',
  onlineFontProviders: 'Online font providers',
  downloadMissingWebFonts: 'Download missing web fonts through enabled providers.',
  webFontProvidersRequireDesktopApp:
    'Online font provider catalogs are unavailable in the web app. Download the desktop app to browse and load provider fonts.',
  fallbackPacks: 'Fallback packs',
  downloadFallbackPacksDescription:
    'Download CJK and Arabic fallbacks before opening files that need them.',
  localFontAccessEnabled: 'Local font access enabled.',
  localFontAccessNotGranted: 'Local font access was not granted.',
  onlineFontProvidersEnabled: 'Online font providers enabled.',
  onlineFontProvidersDisabled: 'Online font providers disabled.',
  providerEnabled: params('Enabled {provider}.'),
  providerDisabled: params('Disabled {provider}.'),
  fallbackDownloaded: 'Fallback fonts downloaded.',
  fallbackDownloadFailed: 'Could not download fallback fonts.',
  downloadedFontCacheCleared: 'Downloaded font cache cleared.',
  downloadedFontCacheClearFailed: 'Could not clear downloaded font cache.',
  clearCache: 'Clear cache',
  localFontAccessPrompt: 'Allow local font access to browse installed fonts.',
  localFontAccessBlocked: 'Local font access is blocked for this site.',
  localFontsUnsupported: 'Local fonts are not available in this browser.',
  allowLocalFonts: 'Allow local fonts',
  fontStatus: 'Font status',
  statusMatchedInstalled: params('Drawn with the installed font “{installed}”.'),
  statusNearestWeight: params(
    'Drawn with the installed font “{installed}”, which lacks this weight.'
  ),
  statusDownloaded: params('Downloaded “{family}” from {provider}.'),
  statusDownloadedFrom: params('Downloaded from {provider}.'),
  statusFromCache: 'Downloaded earlier and kept on this device.',
  statusNotFree: params(
    '“{family}” isn’t available from a free source, so it’s drawn with “{substitute}”. The document keeps “{family}”.'
  ),
  statusSubstituted: params('“{family}” is missing, so it’s drawn with “{substitute}”.'),
  statusUnresolved: params('“{family}” is missing and nothing can draw it.'),
  chooseAnotherFont: 'Choose another font',
  replaceInDocument: 'Replace in document…',
  retryDownload: 'Retry download',
  replaceFonts: 'Replace fonts…',
  missingFontsTitle: 'Missing fonts',
  missingFontsDescription:
    'Fonts in this document that aren’t drawn in their own typeface. Replacing one changes it on every page.',
  missingFontsEmpty: 'Every font in this document is drawn in its own typeface.',
  onPages: params('On {pages}'),
  suggestedFonts: 'Suggested',
  replaceWith: params('Replace “{family}” with'),
  replace: 'Replace'
} as const

export const fontsMessages = i18n('fonts', fontsMessageDefaults)
