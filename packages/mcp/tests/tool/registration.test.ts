import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { fromUint8Array } from 'js-base64'

import { createMCPSessionManager } from '#mcp/server/sessions'
import { progressNotifier, registerTools } from '#mcp/tool/registration'

const cleanups: (() => Promise<void>)[] = []
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((cleanup) => cleanup()))
})

function request(
  body: unknown,
  sessionId?: string,
  accept = 'application/json, text/event-stream'
) {
  return new Request('http://localhost/mcp', {
    method: 'POST',
    headers: {
      accept,
      'content-type': 'application/json',
      ...(sessionId ? { 'mcp-session-id': sessionId } : {})
    },
    body: JSON.stringify(body)
  })
}

interface ToolResult {
  isError?: boolean
  content: { type: string; text?: string }[]
}

/** An MCP server over a fresh root whose app answers each tool with `results[name]`. */
async function server(results: Record<string, unknown>, progress: (number | null)[] = []) {
  const root = await mkdtemp(join(tmpdir(), 'op-mcp-root-'))
  const manager = createMCPSessionManager({
    serverVersion: '0.0.0',
    registerTools: (mcpServer, agentSession, onToolSettled, streamNotification) =>
      registerTools(mcpServer, {
        streamNotification,
        policy: { allowEval: false, disabledTools: [], scope: 'document' },
        agentSession,
        onToolSettled,
        mcpRoot: root,
        sendRPC: async (body, options) => {
          const { args } = body as { args: { name: string } }
          for (const fraction of progress) options?.onProgress?.({ fraction, step: 'bindings' })
          return { ok: true, result: results[args.name] }
        }
      })
  })
  cleanups.push(async () => {
    await manager.clear()
    await rm(root, { recursive: true, force: true })
  })
  const connection = await manager.resolveTransport(undefined)
  if ('error' in connection) throw new Error(connection.error)
  const init = await connection.handleRequest(
    request({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'test', version: '1' }
      }
    })
  )
  const sessionId = init.headers.get('mcp-session-id') ?? undefined
  let id = 1
  /** Every JSON-RPC message the call's response carries, notifications first. */
  const messages = async (
    name: string,
    args: Record<string, unknown>,
    meta?: Record<string, unknown>,
    accept?: string
  ): Promise<{ type: string | null; messages: unknown[] }> => {
    const params = { name, arguments: args, ...(meta ? { _meta: meta } : {}) }
    const response = await connection.handleRequest(
      request({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params }, sessionId, accept)
    )
    const type = response.headers.get('content-type')
    const text = await response.text()
    if (text.startsWith('{')) return { type, messages: [JSON.parse(text) as unknown] }
    return { type, messages: parseEvents(text) }
  }
  const call = async (name: string, args: Record<string, unknown>): Promise<ToolResult> => {
    const all = (await messages(name, args)).messages
    return (all.at(-1) as { result: ToolResult }).result
  }
  return { root, call, messages }
}

function parseEvents(text: string): unknown[] {
  return text
    .split('\n')
    .filter((line) => line.startsWith('data: '))
    .map((line) => JSON.parse(line.slice('data: '.length)) as unknown)
}

const zigzag = `M0 0${Array.from({ length: 64 }, (_, i) => ` L${(i + 1) * 3} ${(i % 2) * 20}`).join('')}`
const node = { id: '0:1', name: 'Vector', type: 'VECTOR' }

describe('MCP tool file output', () => {
  test("a tool's own path data is never taken for a file", async () => {
    const { root, call } = await server({ create_vector: node, path_set: node })
    const created = await call('create_vector', { x: 0, y: 0, path: zigzag })
    expect(created.isError).toBeFalsy()
    expect(created.content[0].text).toContain('"VECTOR"')
    const network = JSON.stringify({
      vertices: Array.from({ length: 40 }, (_, i) => ({ x: i, y: i % 2 })),
      segments: Array.from({ length: 39 }, (_, i) => ({ start: i, end: i + 1 }))
    })
    expect((await call('path_set', { id: '0:1', path: network })).isError).toBeFalsy()
    expect(await readdir(root)).toEqual([])
  })

  test('export_pdf writes its file, and without a path returns base64 text', async () => {
    const pdf = new TextEncoder().encode('%PDF-1.3 test')
    const result = { mimeType: 'application/pdf', base64: fromUint8Array(pdf), byteLength: 13 }
    const { root, call } = await server({ export_pdf: result })

    const written = await call('export_pdf', { path: 'out/doc.pdf' })
    expect(written.isError).toBeFalsy()
    expect(new Uint8Array(await readFile(join(root, 'out/doc.pdf')))).toEqual(pdf)

    const inline = await call('export_pdf', {})
    expect(inline.content[0].type).toBe('text')
    expect(inline.content[0].text).toContain(result.base64)
  })
})

describe('MCP tool progress', () => {
  function context(meta: { progressToken: string } | undefined) {
    const sent: unknown[] = []
    const mcpReq = {
      _meta: meta,
      notify: async (notification: unknown) => {
        sent.push(notification)
      }
    }
    return { sent, mcpReq }
  }

  test('a client that asks for progress hears each step that moved', async () => {
    const { sent, mcpReq } = context({ progressToken: 'build-1' })
    const notify = progressNotifier({ mcpReq })
    for (const fraction of [0.2, 0.2, null, 0.6]) notify?.report({ fraction, step: 'bindings' })
    await notify?.settled()
    expect(sent).toEqual([
      {
        method: 'notifications/progress',
        params: { progressToken: 'build-1', progress: 0.2, total: 1, message: 'bindings' }
      },
      {
        method: 'notifications/progress',
        params: { progressToken: 'build-1', progress: 0.6, total: 1, message: 'bindings' }
      }
    ])
  })

  test('a client that did not ask hears no progress', () => {
    expect(progressNotifier(context(undefined))).toBeUndefined()
  })

  test('a call that reports progress answers with a stream: its notifications, then the result', async () => {
    const { messages } = await server({ build_design_system: { ok: 1 } }, [0.2, 0.6])
    const answer = await messages('build_design_system', {}, { progressToken: 'build-1' })
    expect(answer.type).toBe('text/event-stream')
    expect(answer.messages.map((message) => (message as { method?: string }).method)).toEqual([
      'notifications/progress',
      'notifications/progress',
      undefined
    ])
    expect(answer.messages[1]).toMatchObject({
      params: { progressToken: 'build-1', progress: 0.6 }
    })
    expect(answer.messages[2]).toMatchObject({ result: { content: [{ type: 'text' }] } })
  })

  test('a call without progress, or a client that takes only JSON, answers with JSON', async () => {
    const { messages } = await server({ build_design_system: { ok: 1 } }, [0.5])
    const quiet = await messages('build_design_system', {})
    expect(quiet.type).toContain('application/json')
    const jsonOnly = await messages(
      'build_design_system',
      {},
      { progressToken: 'build-2' },
      'application/json'
    )
    expect(jsonOnly.type).toContain('application/json')
    expect(jsonOnly.messages).toHaveLength(1)
  })
})
