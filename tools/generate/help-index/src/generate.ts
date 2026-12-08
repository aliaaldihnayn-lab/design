import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { resolveWorkspaceRoot } from '@lawha/package-artifacts-tools'

import { buildHelpIndex, helpIndexProblems, renderHelpIndexModule } from './build'
import { HELP_INDEX_MODULE, readHelpSources } from './files'

const root = await resolveWorkspaceRoot(process.cwd())
const index = buildHelpIndex(readHelpSources(root))
const problems = helpIndexProblems(index)
if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
const target = join(root, HELP_INDEX_MODULE)
writeFileSync(target, renderHelpIndexModule(index))
// Written as `bun run format` would leave it, so regenerating an unchanged index changes nothing.
Bun.spawnSync(['oxfmt', '--write', target], { cwd: root, stdout: 'ignore' })
console.log(`Indexed ${index.articles.length} help articles in ${index.chunks.length} sections.`)
