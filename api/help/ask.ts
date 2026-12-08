// The Help Center's AI answers, a Vercel Function in the web app's project: Vercel deploys every
// file under `api/` as a function, here served at `/api/help/ask` on the Node.js runtime. The
// DeepSeek key is the project's `DEEPSEEK_API_KEY` environment variable and never reaches a client.
// Vercel compiles each function file on its own, without the app's `@/` alias, so the shared
// modules are reached by path.
/* oxlint-disable lawha/no-deep-parent-relative-imports */
import { createHelpAskHandler } from '../../src/app/help/ask/server.js'
import { HELP_INDEX_JSON } from '../../src/app/help/index/data.generated.js'
import { parseHelpIndex } from '../../src/app/help/index/parse.js'
import { createHelpSearch } from '../../src/app/help/search/engine.js'
/* oxlint-enable lawha/no-deep-parent-relative-imports */

const handle = createHelpAskHandler({
  env: {
    DEEPSEEK_API_KEY: process.env.DEEPSEEK_API_KEY,
    DEEPSEEK_MODEL: process.env.DEEPSEEK_MODEL,
    DEEPSEEK_BASE_URL: process.env.DEEPSEEK_BASE_URL,
    HELP_ALLOWED_ORIGINS: process.env.HELP_ALLOWED_ORIGINS,
    HELP_DAILY_LIMIT: process.env.HELP_DAILY_LIMIT
  },
  search: createHelpSearch(parseHelpIndex(HELP_INDEX_JSON))
})

export default {
  fetch: (request: Request) => handle(request)
}
