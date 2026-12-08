/**
 * The lines of a UTF-8 stream as they arrive, however they fall across chunks, then whatever
 * follows the last newline. Stopping early releases the stream.
 */
export async function* streamLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    for (let next = await reader.read(); !next.done; next = await reader.read()) {
      buffer += decoder.decode(next.value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      yield* lines
    }
    yield buffer + decoder.decode()
  } finally {
    reader.releaseLock()
  }
}
