import { describe, expect, test } from 'bun:test'

import {
  forEachSliced,
  inlineTaskRun,
  weightedProgress,
  yieldToEventLoop,
  type TaskProgressUpdate
} from '#core/tasks'

describe('forEachSliced', () => {
  test('visits every item in order, in steps that pause between them', async () => {
    const seen: number[] = []
    let steps = 0
    let pauses = 0
    const run = inlineTaskRun({
      step: (part) => {
        steps++
        return part()
      },
      pause: async () => {
        pauses++
      }
    })
    const progress: number[] = []
    await forEachSliced(
      [1, 2, 3, 4, 5],
      (item) => {
        seen.push(item)
        // Each item outlasts the budget, so each gets its own step.
        const until = performance.now() + 2
        while (performance.now() < until);
      },
      run,
      { budgetMs: 1, onProgress: (done) => progress.push(done) }
    )
    expect(seen).toEqual([1, 2, 3, 4, 5])
    expect(steps).toBe(5)
    expect(pauses).toBe(4)
    expect(progress).toEqual([1, 2, 3, 4, 5])
  })

  test('stops with the signal’s reason once the run is cancelled', async () => {
    const controller = new AbortController()
    const seen: number[] = []
    const run = inlineTaskRun({
      signal: controller.signal,
      pause: async () => controller.abort(new Error('stop'))
    })
    const done = forEachSliced([1, 2, 3], (item) => seen.push(item), run, { budgetMs: -1 })
    await expect(done).rejects.toThrow('stop')
    expect(seen).toEqual([1])
  })
})

describe('weightedProgress', () => {
  test('maps each part onto its share of the whole', () => {
    const updates: TaskProgressUpdate[] = []
    const progress = weightedProgress(
      { progress: (update) => updates.push(update) },
      { read: 1, write: 3 }
    )
    progress('read')
    progress('read', 1)
    progress('write', 0.5)
    progress('write', 2)
    expect(updates).toEqual([
      { step: 'read', fraction: 0 },
      { step: 'read', fraction: 0.25 },
      { step: 'write', fraction: 0.625 },
      { step: 'write', fraction: 1 }
    ])
  })
})

test('yieldToEventLoop lets a queued task run first', async () => {
  const state = { ran: false }
  setTimeout(() => {
    state.ran = true
  }, 0)
  // A timer may need several turns before it is due; a microtask chain never gives it one.
  const until = performance.now() + 1000
  while (!state.ran && performance.now() < until) await yieldToEventLoop()
  expect(state.ran).toBe(true)
})
