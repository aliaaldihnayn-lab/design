import { count } from '@nanostores/i18n'

import { i18n } from '#vue/i18n/create'

/** The Help Center: its search, articles and AI answers, in the app and on the docs site. */
export const helpMessageDefaults = {
  title: 'Help Center',
  open: 'Help',
  description: 'Search the help articles or ask a question.',
  searchPlaceholder: 'Search help, e.g. missing fonts',
  searchLabel: 'Search the Help Center',
  modeSearch: 'Search',
  modeAsk: 'Ask AI',
  results: count({ one: '{count} article', many: '{count} articles' }),
  noResults: 'No articles match. Try other words, or ask AI.',
  categories: 'Topics',
  back: 'Back',
  close: 'Close help',
  openOnWebsite: 'Open on the website',
  related: 'Related articles',
  askPlaceholder: 'Ask a question about Lawha',
  ask: 'Ask',
  stop: 'Stop',
  answering: 'Writing an answer…',
  sources: 'Sources',
  askDisclaimer: 'Answers come from the Help Center articles and can be wrong.',
  askUnavailable: 'AI answers are not available right now. Search the articles instead.',
  askRateLimited: 'Too many questions in a short time. Try again in a minute.',
  askFailed: 'The answer could not be finished. Try again.',
  askOffline: 'You seem to be offline. Search still works without a connection.',
  contextHelp: 'Help about this'
} as const

export const helpMessages = i18n('help', helpMessageDefaults)
