import type { Page } from '@playwright/test'

export interface MainThreadReport {
  /** The longest task that held the main thread, in milliseconds. */
  longestTaskMs: number
  longTasks: number
  /** How long each input waited for the main thread before its handlers ran, in milliseconds. */
  inputDelaysMs: number[]
}

/**
 * Watches the main thread while `run` works: long tasks, and how long each key press, click,
 * or pointer press waited before its handlers ran (the Event Timing API's input delay).
 */
export async function watchMainThread(
  page: Page,
  run: () => Promise<void>
): Promise<MainThreadReport> {
  const probe = await page.evaluateHandle(() => {
    const longTasks: number[] = []
    const delays: number[] = []
    const tasks = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longTasks.push(entry.duration)
    })
    tasks.observe({ type: 'longtask' })
    const inputs = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!(entry instanceof PerformanceEventTiming)) continue
        if (!/^(keydown|keyup|pointerdown|pointerup|click|mousedown|input)$/.test(entry.name))
          continue
        delays.push(entry.processingStart - entry.startTime)
      }
    })
    // `durationThreshold` is in the Event Timing spec but not yet in TypeScript's DOM types.
    const init: PerformanceObserverInit & { durationThreshold: number } = {
      type: 'event',
      durationThreshold: 16,
      buffered: false
    }
    inputs.observe(init)
    return {
      read: () => ({
        longestTaskMs: Math.round(Math.max(0, ...longTasks)),
        longTasks: longTasks.length,
        inputDelaysMs: delays.map((delay) => Math.round(delay))
      }),
      dispose() {
        tasks.disconnect()
        inputs.disconnect()
      }
    }
  })
  try {
    await run()
    return await probe.evaluate((probe) => probe.read())
  } finally {
    try {
      await probe.evaluate((probe) => probe.dispose())
    } finally {
      await probe.dispose()
    }
  }
}
