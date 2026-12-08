import { traceImage, type TraceOptions, type TraceResult } from './index'
import type { TracePixels } from './quantize'

type TraceAnswer = { result: TraceResult } | { error: string }

function isAnswer(value: unknown): value is TraceAnswer {
  return typeof value === 'object' && value !== null && ('result' in value || 'error' in value)
}

/**
 * Traces `pixels` in a worker of its own, so a large image traces while the page keeps drawing
 * and taking input; cancelling `signal` stops the worker. Where there are no workers, as in the
 * CLI, it traces here.
 */
export function traceImageOffThread(
  pixels: TracePixels,
  options: Partial<TraceOptions> = {},
  signal?: AbortSignal
): Promise<TraceResult> {
  if (typeof Worker === 'undefined') return Promise.resolve(traceImage(pixels, options))
  signal?.throwIfAborted()
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  return new Promise<TraceResult>((resolve, reject) => {
    const stop = () => {
      worker.terminate()
      reject(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException('The operation was aborted', 'AbortError')
      )
    }
    signal?.addEventListener('abort', stop, { once: true })
    const finish = () => {
      signal?.removeEventListener('abort', stop)
      worker.terminate()
    }
    worker.onmessage = (event: MessageEvent<unknown>) => {
      finish()
      const answer = event.data
      if (!isAnswer(answer)) reject(new Error('The trace worker sent an unknown answer'))
      else if ('error' in answer) reject(new Error(answer.error))
      else resolve(answer.result)
    }
    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'The trace worker failed'))
    }
    // A copy of the pixels moves to the worker; the caller keeps its own.
    const data = pixels.data.slice()
    worker.postMessage({ pixels: { ...pixels, data }, options }, [data.buffer])
  })
}
