/**
 * Background removal on this device, in a worker of its own (`./worker.ts`) that keeps the model
 * loaded between uses. Cancelling stops the worker, so the next removal loads the model again,
 * from the browser's cache.
 */

type WorkerAnswer = { id: number; png: Uint8Array } | { id: number; error: string }

function isAnswer(value: unknown): value is WorkerAnswer {
  return typeof value === 'object' && value !== null && 'id' in value
}

let worker: Worker | null = null
let nextId = 0

function removalWorker(): Worker {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
  return worker
}

/** The image with its background made transparent, as PNG; `signal` stops it. */
export function removeImageBackground(
  bytes: Uint8Array,
  signal?: AbortSignal
): Promise<Uint8Array> {
  signal?.throwIfAborted()
  const target = removalWorker()
  const id = ++nextId
  return new Promise<Uint8Array>((resolve, reject) => {
    const finish = () => {
      target.removeEventListener('message', onMessage)
      target.removeEventListener('error', onError)
      signal?.removeEventListener('abort', onAbort)
    }
    const onMessage = (event: MessageEvent<unknown>) => {
      const answer = event.data
      if (!isAnswer(answer) || answer.id !== id) return
      finish()
      if ('error' in answer) reject(new Error(answer.error))
      else resolve(answer.png)
    }
    const onError = (event: ErrorEvent) => {
      finish()
      reject(new Error(event.message || 'The background removal worker failed'))
    }
    const onAbort = () => {
      finish()
      target.terminate()
      if (worker === target) worker = null
      reject(
        signal?.reason instanceof Error
          ? signal.reason
          : new DOMException('The operation was aborted', 'AbortError')
      )
    }
    target.addEventListener('message', onMessage)
    target.addEventListener('error', onError)
    signal?.addEventListener('abort', onAbort, { once: true })
    // A copy of the image moves to the worker; the document keeps its own.
    const copy = bytes.slice()
    target.postMessage({ id, bytes: copy }, [copy.buffer])
  })
}
