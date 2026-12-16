import type { Page } from '@playwright/test'

export interface InputLatencyReport {
  /** Inputs measured. */
  count: number
  /** How long the median input took to reach a drawn frame, in milliseconds. */
  p50: number
  /** The same for the 95th percentile. */
  p95: number
  /** The longest task that held the main thread meanwhile, in milliseconds. */
  longestTaskMs: number
}

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))])
}

/**
 * Times each pointer, wheel, and key input `run` sends from the moment the browser stamped it
 * to the end of the frame that follows its handlers, which is when the person sees the answer,
 * and the longest task meanwhile. Inputs that queue behind a busy main thread count their wait.
 */
export async function measureInputLatency(
  page: Page,
  run: () => Promise<void>
): Promise<InputLatencyReport> {
  const probe = await page.evaluateHandle(() => {
    const latencies: number[] = []
    const tasks: number[] = []
    const stamps: number[] = []
    const channel = new MessageChannel()
    // A message posted from an animation frame callback runs after that frame is drawn.
    channel.port1.onmessage = (event: MessageEvent<number>) => {
      latencies.push(performance.now() - stamps[event.data])
    }
    const types = ['pointermove', 'pointerdown', 'pointerup', 'wheel', 'keydown'] as const
    const listener = (event: Event) => {
      const id = stamps.push(event.timeStamp) - 1
      requestAnimationFrame(() => channel.port2.postMessage(id))
    }
    for (const type of types) window.addEventListener(type, listener, { capture: true })
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push(entry.duration)
    })
    observer.observe({ type: 'longtask' })
    return {
      read: () => ({ latencies: [...latencies], tasks: [...tasks] }),
      dispose() {
        for (const type of types) window.removeEventListener(type, listener, { capture: true })
        observer.disconnect()
        channel.port1.close()
      }
    }
  })
  try {
    await run()
    // The last input's frame.
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            setTimeout(resolve, 50)
          })
        })
    )
    const { latencies, tasks } = await probe.evaluate((probe) => probe.read())
    const sorted = [...latencies].sort((a, b) => a - b)
    return {
      count: sorted.length,
      p50: percentile(sorted, 0.5),
      p95: percentile(sorted, 0.95),
      longestTaskMs: Math.round(Math.max(0, ...tasks))
    }
  } finally {
    try {
      await probe.evaluate((probe) => probe.dispose())
    } finally {
      await probe.dispose()
    }
  }
}

/**
 * How many frames of a drag the canvas drew from its recorded page rather than drawing the whole
 * page again (`packages/core/src/canvas/renderer/move-preview.ts`).
 */
export async function moveFramesDrawnFromRecordedPage(page: Page): Promise<number> {
  return page.evaluate(() => {
    const store = window.lawha?.getStore?.()
    if (!store) throw new Error('Lawha store not initialized')
    let frames = 0
    for (const renderer of store.canvasRenderers) frames += renderer.movePreview.framesDrawn
    return frames
  })
}
