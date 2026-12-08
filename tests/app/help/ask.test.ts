import { describe, expect, test } from 'bun:test'

import * as v from 'valibot'

import { askHelp } from '@/app/help/ask/client'
import { questionLanguage } from '@/app/help/ask/language'
import { createHelpRateLimiter } from '@/app/help/ask/rate-limit'
import { createHelpAskHandler, type HelpAskEnvironment } from '@/app/help/ask/server'
import { HELP_INDEX_JSON } from '@/app/help/index/data.generated'
import { parseHelpIndex } from '@/app/help/index/parse'
import { HELP_SITE_ORIGIN } from '@/app/help/links'
import { helpAskEventSchema } from '@/app/help/schema'
import { createHelpSearch } from '@/app/help/search/engine'
import type { HelpAskEvent } from '@/app/help/types'

const search = createHelpSearch(parseHelpIndex(HELP_INDEX_JSON))
const ENDPOINT = 'https://lawha-aliaaldihnayn-4860.vercel.app/api/help/ask'

const upstreamRequestSchema = v.object({
  model: v.string(),
  stream: v.literal(true),
  messages: v.tuple([
    v.object({ role: v.literal('system'), content: v.string() }),
    v.object({ role: v.literal('user'), content: v.string() })
  ])
})

/** A DeepSeek stand-in that records what it was asked and streams `parts` as SSE. */
function fakeDeepSeek(parts: string[], status = 200) {
  const calls: {
    url: string
    headers: Headers
    body: v.InferOutput<typeof upstreamRequestSchema>
  }[] = []
  const fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = v.parse(
      v.pipe(v.string(), v.parseJson(), upstreamRequestSchema),
      typeof init?.body === 'string' ? init.body : ''
    )
    calls.push({
      url: input instanceof Request ? input.url : input.toString(),
      headers: new Headers(init?.headers),
      body
    })
    if (status !== 200) return new Response('{"error":"x"}', { status })
    const lines = [
      ...parts.map(
        (content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`
      ),
      'data: [DONE]\n\n'
    ]
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Split mid-line, as a network would.
        const text = new TextEncoder().encode(lines.join(''))
        controller.enqueue(text.slice(0, 17))
        controller.enqueue(text.slice(17))
        controller.close()
      }
    })
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } })
  }
  const call = (index = 0) => {
    const found = calls.at(index)
    if (!found) throw new Error('DeepSeek was not called')
    return found
  }
  return { fetch, calls, call }
}

function handler(env: HelpAskEnvironment, upstream = fakeDeepSeek(['ok'])) {
  return createHelpAskHandler({
    env,
    search,
    fetch: upstream.fetch,
    limiter: createHelpRateLimiter({ perMinute: 100, perDay: 100 })
  })
}

function ask(question: unknown, headers: Record<string, string> = {}) {
  return new Request(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(question)
  })
}

async function events(response: Response): Promise<HelpAskEvent[]> {
  const text = await response.text()
  return text
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => v.parse(v.pipe(v.string(), v.parseJson(), helpAskEventSchema), line))
}

const KEY = { DEEPSEEK_API_KEY: 'sk-test' }

describe('help AI endpoint', () => {
  test('answers 503 without a key, before calling DeepSeek', async () => {
    const upstream = fakeDeepSeek(['x'])
    const response = await handler({}, upstream)(ask({ question: 'missing fonts' }))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'unavailable' })
    expect(upstream.calls).toHaveLength(0)
  })

  test('sends the retrieved help sections and the rules to DeepSeek with the key', async () => {
    const upstream = fakeDeepSeek(['Open ', '**Replace fonts…**.'])
    const response = await handler(
      KEY,
      upstream
    )(ask({ question: 'How do I replace missing fonts?' }))
    expect(response.status).toBe(200)
    const call = upstream.call()
    expect(call.url).toBe('https://api.deepseek.com/chat/completions')
    expect(call.headers.get('authorization')).toBe('Bearer sk-test')
    expect(call.body.model).toBe('deepseek-flash')
    const [system, user] = call.body.messages
    expect(system.content).toContain('only from the help articles')
    expect(system.content).toContain('English')
    expect(user.content).toContain('<help>')
    expect(user.content).toContain(`${HELP_SITE_ORIGIN}/en/help/fonts`)
    expect(user.content).toContain('Question: How do I replace missing fonts?')
  })

  test('streams sources, then the answer, then done', async () => {
    const response = await handler(
      KEY,
      fakeDeepSeek(['Open ', 'Missing fonts.'])
    )(ask({ question: 'missing fonts' }))
    expect(response.headers.get('content-type')).toContain('application/x-ndjson')
    const stream = await events(response)
    expect(stream[0]?.type).toBe('sources')
    if (stream[0]?.type === 'sources') expect(stream[0].sources[0]?.slug).toBe('fonts')
    const text = stream.flatMap((event) => (event.type === 'delta' ? [event.text] : [])).join('')
    expect(text).toBe('Open Missing fonts.')
    expect(stream.at(-1)).toEqual({ type: 'done' })
  })

  test('asks for an answer in the language of the question', async () => {
    const upstream = fakeDeepSeek(['…'])
    await handler(KEY, upstream)(ask({ question: 'كيف أستبدل الخطوط المفقودة؟', locale: 'en' }))
    const [system, user] = upstream.call().body.messages
    expect(system.content).toContain('Arabic')
    expect(user.content).toContain(`${HELP_SITE_ORIGIN}/help/fonts`)
    expect(questionLanguage('How do I use طبقة?')).toBe('en')
    expect(questionLanguage('ما هي الطبقة layer')).toBe('ar')
  })

  test('declines a question the Help Center does not cover without calling DeepSeek', async () => {
    const upstream = fakeDeepSeek(['x'])
    const response = await handler(KEY, upstream)(ask({ question: 'zzqx vvbn qqwerty' }))
    const stream = await events(response)
    expect(upstream.calls).toHaveLength(0)
    expect(stream[0]).toEqual({ type: 'sources', sources: [] })
    expect(stream.some((event) => event.type === 'delta')).toBe(true)
  })

  test('limits each address per minute and answers 429 with Retry-After', async () => {
    const limited = createHelpAskHandler({
      env: KEY,
      search,
      fetch: fakeDeepSeek(['ok']).fetch,
      limiter: createHelpRateLimiter({ perMinute: 2, perDay: 10 })
    })
    const from = (ip: string) => ask({ question: 'missing fonts' }, { 'x-forwarded-for': ip })
    expect((await limited(from('1.1.1.1'))).status).toBe(200)
    expect((await limited(from('1.1.1.1'))).status).toBe(200)
    const third = await limited(from('1.1.1.1'))
    expect(third.status).toBe(429)
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(0)
    expect((await limited(from('2.2.2.2'))).status).toBe(200)
  })

  test('stops everyone at the daily total', () => {
    let now = 0
    const limiter = createHelpRateLimiter({ globalPerDay: 2, now: () => now })
    expect(limiter.take('a').allowed).toBe(true)
    expect(limiter.take('b').allowed).toBe(true)
    expect(limiter.take('c').allowed).toBe(false)
    now = 86_400_000
    expect(limiter.take('c').allowed).toBe(true)
  })

  test('rejects questions that are empty, too long or not JSON', async () => {
    const ask400 = handler(KEY)
    expect((await ask400(ask({ question: '' }))).status).toBe(400)
    expect((await ask400(ask({ question: 'x'.repeat(501) }))).status).toBe(400)
    const notJSON = new Request(ENDPOINT, { method: 'POST', body: 'hello' })
    expect((await ask400(notJSON)).status).toBe(400)
    const huge = new Request(ENDPOINT, { method: 'POST', body: 'x'.repeat(5000) })
    expect((await ask400(huge)).status).toBe(413)
  })

  test('allows CORS for the docs site, the app and the desktop app only', async () => {
    const ask200 = handler(KEY)
    for (const origin of [HELP_SITE_ORIGIN, 'tauri://localhost', new URL(ENDPOINT).origin]) {
      const preflight = await ask200(
        new Request(ENDPOINT, { method: 'OPTIONS', headers: { origin } })
      )
      expect(preflight.status).toBe(204)
      expect(preflight.headers.get('access-control-allow-origin')).toBe(origin)
    }
    const evil = await ask200(
      ask({ question: 'missing fonts' }, { origin: 'https://evil.example' })
    )
    expect(evil.status).toBe(403)
    expect(evil.headers.get('access-control-allow-origin')).toBeNull()
    const extra = handler({ ...KEY, HELP_ALLOWED_ORIGINS: 'https://help.example' })
    const allowed = await extra(
      ask({ question: 'missing fonts' }, { origin: 'https://help.example' })
    )
    expect(allowed.status).toBe(200)
  })

  test('reports a rejected key as unavailable and other failures as upstream errors', async () => {
    expect((await handler(KEY, fakeDeepSeek([], 401))(ask({ question: 'fonts' }))).status).toBe(503)
    expect((await handler(KEY, fakeDeepSeek([], 500))(ask({ question: 'fonts' }))).status).toBe(502)
  })

  test('the client reads the streamed answer and maps failures', async () => {
    const serve = handler(KEY, fakeDeepSeek(['A', 'B']))
    const local = (async (input: RequestInfo | URL, init?: RequestInit) =>
      serve(new Request(input, init))) as typeof fetch
    let text = ''
    let sources = 0
    const outcome = await askHelp('missing fonts', {
      locale: 'en',
      endpoint: ENDPOINT,
      fetch: local,
      onDelta: (delta) => (text += delta),
      onSources: (found) => (sources = found.length)
    })
    expect(outcome).toBe('done')
    expect(text).toBe('AB')
    expect(sources).toBeGreaterThan(0)
    const unavailable = handler({})
    const missing = (async (input: RequestInfo | URL, init?: RequestInit) =>
      unavailable(new Request(input, init))) as typeof fetch
    expect(
      await askHelp('fonts', {
        locale: 'en',
        endpoint: ENDPOINT,
        fetch: missing,
        onDelta: () => undefined
      })
    ).toBe('unavailable')
  })
})
