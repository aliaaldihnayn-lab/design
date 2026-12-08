import * as v from 'valibot'

import { HELP_SITE_ORIGIN, helpArticleURL } from '../links.js'
import { helpAskRequestSchema } from '../schema.js'
import type { HelpPassage, HelpSearch } from '../search/engine.js'
import type { HelpAskEvent, HelpLocale, HelpSource } from '../types.js'
import { questionLanguage } from './language.js'
import { HELP_NO_MATCH_ANSWER, helpSystemPrompt, helpUserPrompt } from './prompt.js'
import { createHelpRateLimiter, type HelpRateLimiter } from './rate-limit.js'

/** The settings the endpoint reads from the Vercel project's environment variables. */
export interface HelpAskEnvironment {
  DEEPSEEK_API_KEY?: string
  /** `deepseek-flash` unless set; DeepSeek also serves `deepseek-v4-pro`. */
  DEEPSEEK_MODEL?: string
  DEEPSEEK_BASE_URL?: string
  /** More origins allowed to call the endpoint, comma separated. */
  HELP_ALLOWED_ORIGINS?: string
  /** Questions one instance answers per day, for all callers together. */
  HELP_DAILY_LIMIT?: string
}

/** `fetch` as the endpoint calls it, so tests can stand in for DeepSeek. */
export type HelpFetch = (input: string, init?: RequestInit) => Promise<Response>

export interface HelpAskDependencies {
  env: HelpAskEnvironment
  search: HelpSearch
  fetch?: HelpFetch
  limiter?: HelpRateLimiter
}

const DEFAULT_MODEL = 'deepseek-flash'
const DEFAULT_BASE_URL = 'https://api.deepseek.com'
const DEFAULT_DAILY_LIMIT = 2000
const MAX_BODY_BYTES = 4096
const MAX_SOURCES = 4
const MAX_ANSWER_TOKENS = 900
const UPSTREAM_TIMEOUT_MS = 30_000

/** The desktop app's web view origins on macOS, Linux and Windows. */
const TAURI_ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']

const upstreamChunkSchema = v.object({
  choices: v.array(
    v.object({
      delta: v.optional(v.object({ content: v.optional(v.nullable(v.string())) }))
    })
  )
})

function allowedOrigins(request: Request, env: HelpAskEnvironment): Set<string> {
  const extra = (env.HELP_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)
  return new Set([new URL(request.url).origin, HELP_SITE_ORIGIN, ...TAURI_ORIGINS, ...extra])
}

function corsHeaders(origin: string | null): Record<string, string> {
  if (!origin) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  }
}

function json(status: number, body: object, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  })
}

function clientAddress(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || request.headers.get('x-real-ip') || 'unknown'
}

function sourcesOf(passages: readonly HelpPassage[]): HelpSource[] {
  const sources = new Map<string, HelpSource>()
  for (const { chunk } of passages) {
    const key = `${chunk.locale}/${chunk.slug}`
    if (sources.has(key)) continue
    sources.set(key, {
      title: chunk.title,
      slug: chunk.slug,
      url: helpArticleURL(chunk.locale, chunk.slug)
    })
  }
  return [...sources.values()].slice(0, MAX_SOURCES)
}

/** Passages in the question's language, topped up from the other one when it has too few. */
function retrieve(search: HelpSearch, question: string, language: HelpLocale): HelpPassage[] {
  const passages = search.retrieve(question, { locale: language })
  if (passages.length >= 2) return passages
  const other: HelpLocale = language === 'ar' ? 'en' : 'ar'
  return [...passages, ...search.retrieve(question, { locale: other, limit: 4 })]
}

function encodeEvent(event: HelpAskEvent): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(event)}\n`)
}

/** Text deltas of DeepSeek's OpenAI-compatible server-sent events, until `data: [DONE]`. */
async function* upstreamDeltas(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      const value = next.value
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const data = line.trim()
        if (!data.startsWith('data:')) continue
        const payload = data.slice('data:'.length).trim()
        if (payload === '[DONE]') return
        const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), upstreamChunkSchema), payload)
        if (!parsed.success) continue
        const text = parsed.output.choices[0]?.delta?.content
        if (text) yield text
      }
    }
  } finally {
    reader.releaseLock()
  }
}

function answerStream(
  sources: HelpSource[],
  deltas: AsyncGenerator<string> | readonly string[]
): ReadableStream<Uint8Array> {
  return new ReadableStream({
    async start(controller) {
      controller.enqueue(encodeEvent({ type: 'sources', sources }))
      try {
        for await (const text of deltas) controller.enqueue(encodeEvent({ type: 'delta', text }))
        controller.enqueue(encodeEvent({ type: 'done' }))
      } catch {
        controller.enqueue(encodeEvent({ type: 'error', code: 'upstream' }))
      }
      controller.close()
    }
  })
}

/**
 * DeepSeek's streamed answer, or a Response saying why there is none: 503 when the operator's key
 * is rejected or out of balance, which is not the visitor's fault, 502 for anything else.
 */
async function askDeepSeek(
  fetchUpstream: HelpFetch,
  env: HelpAskEnvironment,
  apiKey: string,
  language: HelpLocale,
  question: string,
  passages: readonly HelpPassage[]
): Promise<ReadableStream<Uint8Array> | Response> {
  let upstream: Response
  try {
    upstream = await fetchUpstream(
      `${env.DEEPSEEK_BASE_URL?.trim() || DEFAULT_BASE_URL}/chat/completions`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL?.trim() || DEFAULT_MODEL,
          messages: [
            { role: 'system', content: helpSystemPrompt(language) },
            { role: 'user', content: helpUserPrompt(question, passages) }
          ],
          stream: true,
          // An answer from given passages needs no reasoning pass; it would only delay the text.
          thinking: { type: 'disabled' },
          temperature: 0.2,
          max_tokens: MAX_ANSWER_TOKENS
        }),
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)
      }
    )
  } catch {
    return new Response(null, { status: 502 })
  }
  if (upstream.ok && upstream.body) return upstream.body
  return new Response(null, {
    status: upstream.status === 401 || upstream.status === 402 ? 503 : 502
  })
}

/**
 * The Help Center's AI answer endpoint: it finds the help sections that match a question, asks
 * DeepSeek to answer from them alone in the question's language, and streams the answer as NDJSON
 * events (`sources`, then `delta`s, then `done` or `error`). Questions are never logged.
 */
export function createHelpAskHandler(deps: HelpAskDependencies) {
  const fetchUpstream = deps.fetch ?? fetch
  const limiter =
    deps.limiter ??
    createHelpRateLimiter({
      globalPerDay: Number(deps.env.HELP_DAILY_LIMIT) || DEFAULT_DAILY_LIMIT
    })

  return async function handleHelpAsk(request: Request): Promise<Response> {
    const origin = request.headers.get('origin')
    if (origin && !allowedOrigins(request, deps.env).has(origin))
      return json(403, { error: 'forbidden' }, { Vary: 'Origin' })
    const cors = corsHeaders(origin)

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST')
      return json(405, { error: 'method-not-allowed' }, { ...cors, Allow: 'POST, OPTIONS' })

    const apiKey = deps.env.DEEPSEEK_API_KEY?.trim()
    if (!apiKey) return json(503, { error: 'unavailable' }, cors)

    if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES)
      return json(413, { error: 'too-large' }, cors)
    const body = await request.text()
    if (body.length > MAX_BODY_BYTES) return json(413, { error: 'too-large' }, cors)
    const parsed = v.safeParse(v.pipe(v.string(), v.parseJson(), helpAskRequestSchema), body)
    if (!parsed.success) return json(400, { error: 'invalid' }, cors)

    const limit = limiter.take(clientAddress(request))
    if (!limit.allowed)
      return json(
        429,
        { error: 'rate-limited' },
        { ...cors, 'Retry-After': String(limit.retryAfterSeconds) }
      )

    const { question, locale } = parsed.output
    const language = questionLanguage(question, locale)
    const passages = retrieve(deps.search, question, language)
    const streamHeaders = {
      ...cors,
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store'
    }
    if (passages.length === 0)
      return new Response(answerStream([], [HELP_NO_MATCH_ANSWER[language]]), {
        headers: streamHeaders
      })

    const upstream = await askDeepSeek(
      fetchUpstream,
      deps.env,
      apiKey,
      language,
      question,
      passages
    )
    if (upstream instanceof Response)
      return upstream.status === 503
        ? json(503, { error: 'unavailable' }, cors)
        : json(502, { error: 'upstream' }, cors)
    return new Response(answerStream(sourcesOf(passages), upstreamDeltas(upstream)), {
      headers: streamHeaders
    })
  }
}
