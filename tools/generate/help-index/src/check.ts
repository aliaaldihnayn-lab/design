import { join } from 'node:path'

import { resolveWorkspaceRoot } from '@lawha/package-artifacts-tools'

import { buildHelpIndex, helpIndexProblems } from './build'
import { HELP_INDEX_MODULE, readHelpSources } from './files'

const root = await resolveWorkspaceRoot(process.cwd())
const index = buildHelpIndex(readHelpSources(root))
const problems = helpIndexProblems(index)
// The formatter may rewrap the module, so its value is compared, not its text.
const generated: { HELP_INDEX_JSON?: unknown } = await import(join(root, HELP_INDEX_MODULE))
if (generated.HELP_INDEX_JSON !== JSON.stringify(index))
  problems.push(`${HELP_INDEX_MODULE} is out of date. Run bun run generate:help-index.`)
if (problems.length > 0) {
  console.error(`Help Center check failed:\n${problems.join('\n')}`)
  process.exitCode = 1
} else {
  console.log(`Help Center check passed for ${index.articles.length} articles.`)
}
