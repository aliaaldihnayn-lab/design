import { describe, expect, test } from 'bun:test'

import type { RPCProgress } from '#mcp/rpc-types'
import { readProgressLines, type LineSource } from '#mcp/stdio/progress-lines'

/** A response body that arrives in the chunks given, however lines fall across them. */
function body(chunks: string[]): LineSource {
  const data: ((chunk: string) => void)[] = []
  const end: (() => void)[] = []
  queueMicrotask(() => {
    for (const chunk of chunks) for (const listener of data) listener(chunk)
    for (const listener of end) listener()
  })
  return {
    setEncoding: () => undefined,
    on(event: 'data' | 'end' | 'error', listener: (value: never) => void) {
      if (event === 'data') data.push(listener as (chunk: string) => void)
      else if (event === 'end') end.push(listener as () => void)
      return undefined
    }
  }
}

describe('readProgressLines', () => {
  test('hears each progress line, split across chunks, then answers with the response', async () => {
    const heard: RPCProgress[] = []
    const answer = await readProgressLines(
      body([
        '{"type":"progress","fraction":0.2,"step":"bindings"}\n{"type":"prog',
        'ress","fraction":null,"step":"kit"}\n',
        'not json\n',
        '{"type":"response","status":200,"body":{"ok":true}}'
      ]),
      (progress) => heard.push(progress)
    )
    expect(heard).toEqual([
      { fraction: 0.2, step: 'bindings' },
      { fraction: null, step: 'kit' }
    ])
    expect(answer).toEqual({ status: 200, data: { ok: true } })
  })

  test('a stream that ends without a response fails', async () => {
    await expect(
      readProgressLines(body(['{"type":"progress","fraction":0.5,"step":null}\n']), () => {
        // Progress alone is not an answer.
      })
    ).rejects.toThrow('without a response')
  })
})
