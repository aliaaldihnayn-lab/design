/**
 * Traces images off the main thread (`traceImageOffThread` in `./off-thread.ts`): each message
 * holds the pixels and options, and the answer is the trace or its error.
 */
import { traceImage, type TraceOptions } from './index'
import type { TracePixels } from './quantize'

interface TraceRequest {
  pixels: TracePixels
  options: Partial<TraceOptions>
}

self.onmessage = (event: MessageEvent<TraceRequest>) => {
  try {
    self.postMessage({ result: traceImage(event.data.pixels, event.data.options) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) })
  }
}
