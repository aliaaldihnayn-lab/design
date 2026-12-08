import * as v from 'valibot'

import type { RPCProgress } from '#mcp/rpc-types'

const progressLineSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.variant('type', [
    v.object({
      type: v.literal('progress'),
      fraction: v.nullable(v.number()),
      step: v.nullable(v.string())
    }),
    v.object({ type: v.literal('response'), status: v.number(), body: v.unknown() })
  ])
)

/** What a streamed answer is read from: an HTTP response. */
export interface LineSource {
  setEncoding(encoding: 'utf8'): unknown
  on(event: 'data', listener: (chunk: string) => void): unknown
  on(event: 'end', listener: () => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
}

/**
 * Reads a streamed `/rpc` answer: each progress line goes to `onProgress`, and the last line is
 * the response with its status, as a plain answer would have had.
 */
export function readProgressLines(
  stream: LineSource,
  onProgress: (progress: RPCProgress) => void
): Promise<{ status: number; data: unknown }> {
  return new Promise((resolve, reject) => {
    let pending = ''
    let answer: { status: number; data: unknown } | null = null
    const read = (line: string) => {
      if (!line.trim()) return
      const parsed = v.safeParse(progressLineSchema, line)
      if (!parsed.success) return
      const message = parsed.output
      if (message.type === 'progress')
        onProgress({ fraction: message.fraction, step: message.step })
      else answer = { status: message.status, data: message.body }
    }
    stream.setEncoding('utf8')
    stream.on('data', (chunk: string) => {
      pending += chunk
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) read(line)
    })
    stream.on('end', () => {
      read(pending)
      if (answer) resolve(answer)
      else reject(new Error('The server ended the call without a response'))
    })
    stream.on('error', reject)
  })
}
