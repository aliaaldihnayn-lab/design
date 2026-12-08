import * as v from 'valibot'

import { HELP_ASK_PATH, HELP_WEB_APP_ORIGIN } from '../links.js'
import { helpAskEventSchema } from '../schema.js'
import type { HelpLocale, HelpSource } from '../types.js'

/** How an answer ended: in full, or why it stopped. */
export type HelpAskOutcome = 'done' | 'unavailable' | 'rate-limited' | 'failed' | 'offline'

export interface HelpAskHandlers {
  onSources?: (sources: HelpSource[]) => void
  onDelta: (text: string) => void
}

export interface HelpAskOptions extends HelpAskHandlers {
  locale: HelpLocale
  /** The endpoint's URL; the web app asks its own origin, other hosts the web app's. */
  endpoint: string
  signal?: AbortSignal
  fetch?: (input: string, init?: RequestInit) => Promise<Response>
}

/**
 * Where a host asks for answers: the web app on Vercel its own origin, and anything else (the
 * desktop app, a local dev server, the docs site) the deployed web app.
 */
export function helpAskEndpoint(origin: string | null): string {
  if (origin?.endsWith('.vercel.app') || origin === HELP_WEB_APP_ORIGIN)
    return `${origin}${HELP_ASK_PATH}`
  return `${HELP_WEB_APP_ORIGIN}${HELP_ASK_PATH}`
}

function failure(status: number): HelpAskOutcome {
  if (status === 429) return 'rate-limited'
  if (status === 503) return 'unavailable'
  return 'failed'
}

/** Asks the Help Center's AI and streams its answer to the handlers. */
export async function askHelp(question: string, options: HelpAskOptions): Promise<HelpAskOutcome> {
  let response: Response
  try {
    response = await (options.fetch ?? fetch)(options.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, locale: options.locale }),
      signal: options.signal
    })
  } catch {
    return options.signal?.aborted ? 'done' : 'offline'
  }
  if (!response.ok || !response.body) return failure(response.status)

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let outcome: HelpAskOutcome = 'failed'
  const read = (line: string) => {
    if (!line.trim()) return
    const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), helpAskEventSchema), line)
    if (!parsed.success) return
    const event = parsed.output
    if (event.type === 'sources') options.onSources?.(event.sources)
    else if (event.type === 'delta') options.onDelta(event.text)
    else if (event.type === 'done') outcome = 'done'
    else outcome = 'failed'
  }
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      const value = next.value
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) read(line)
    }
    read(buffer)
  } catch {
    return options.signal?.aborted ? 'done' : 'offline'
  }
  return outcome
}
