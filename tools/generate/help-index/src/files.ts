import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { HelpSourceFile } from './build'

export const HELP_INDEX_MODULE = 'src/app/help/index/data.generated.ts'
const HELP_DIRECTORIES = ['help', 'en/help']

/** Every Markdown page of the Help Center in the docs site, Arabic and English. */
export function readHelpSources(repoRoot: string): HelpSourceFile[] {
  const docsRoot = join(repoRoot, 'packages/docs')
  return HELP_DIRECTORIES.flatMap((directory) =>
    readdirSync(join(docsRoot, directory))
      .filter((name) => name.endsWith('.md'))
      .toSorted()
      .map((name) => ({
        path: `${directory}/${name}`,
        source: readFileSync(join(docsRoot, directory, name), 'utf8')
      }))
  )
}
