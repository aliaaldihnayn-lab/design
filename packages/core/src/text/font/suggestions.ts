import { uniq } from 'es-toolkit'

import { DEFAULT_FONT_FAMILY } from '#core/constants'
import { fontManager, type FontManager } from '#core/text/font/manager'
import { parseFontName } from '#core/text/font/match/parse'
import { fontStandIn } from '#core/text/font/stand-in'

/** How many families are suggested in place of one. */
const SUGGESTION_COUNT = 6

/**
 * Families to set in place of a missing one, likeliest first: what draws it now (another
 * spelling installed, a download, an open twin), the open families made to stand in for it,
 * installed families of the same name's first word ("Helvetica" for "Helvetica Now"), and the
 * default family. The missing family itself is never suggested.
 */
export function fontReplacementSuggestions(
  family: string,
  style = 'Regular',
  manager: FontManager = fontManager
): string[] {
  const resolution = manager.fontResolution(family, style)
  const standIn = fontStandIn(family)
  const head = parseFontName(family).coreWords[0]
  const related = head
    ? manager
        .installedFamilies()
        .filter((installed) => parseFontName(installed).coreWords[0] === head)
        .sort((a, b) => a.length - b.length)
    : []
  return uniq([
    ...(resolution ? [resolution.family] : []),
    ...(standIn?.metricCompatible ? [standIn.metricCompatible] : []),
    ...(standIn?.similar ? [standIn.similar] : []),
    ...related,
    ...(standIn ? [standIn.family] : []),
    DEFAULT_FONT_FAMILY
  ])
    .filter((suggestion) => suggestion !== family)
    .slice(0, SUGGESTION_COUNT)
}
