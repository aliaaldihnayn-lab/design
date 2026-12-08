import { createHelpSearch, type HelpSearch } from '../search/engine'
import { parseHelpIndex } from './parse'

let loading: Promise<HelpSearch> | null = null

/**
 * The Help Center's search over its bundled index. The index is split from the main bundle and
 * loaded once, the first time help opens, so it also works offline in the desktop app.
 */
export function loadHelpSearch(): Promise<HelpSearch> {
  loading ??= import('./data.generated').then(({ HELP_INDEX_JSON }) =>
    createHelpSearch(parseHelpIndex(HELP_INDEX_JSON))
  )
  return loading
}
