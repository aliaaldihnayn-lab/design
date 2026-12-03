/**
 * Long work that runs while the person keeps working: progress, cancellation, and the steps and
 * pauses that keep the main thread free. Front ends show and cancel the work; the work itself
 * only reports through a `TaskRun`, so it runs the same headless, where nothing pauses.
 */

import { noop } from 'es-toolkit'

/** What long work reports as it goes. */
export interface TaskProgressUpdate {
  /** The share of the work done, from 0 to 1; `null` when it cannot be measured. */
  fraction?: number | null
  /** What the work is doing now, as a key its front end names, such as `bindings`. */
  step?: string
}

/** How long work runs: where it reports, when it pauses, and how its edits are recorded. */
export interface TaskRun {
  /** Aborts when the person cancels; the work stops at its next step. */
  readonly signal?: AbortSignal
  progress(update: TaskProgressUpdate): void
  /**
   * Runs one part of the work's edit. A host records each step apart from what the person does
   * between them, and the steps together as one undo step; without a host it runs inline.
   */
  step<T>(run: () => T): T
  /** A step that awaits before it ends, such as one that renders design JSX. */
  stepAsync<T>(run: () => Promise<T>): Promise<T>
  /** Gives the event loop a turn, so input and drawing run between steps. */
  pause(): Promise<void>
}

/** A run with nobody watching: steps run inline and nothing pauses, as the CLI runs work. */
export function inlineTaskRun(overrides: Partial<TaskRun> = {}): TaskRun {
  return {
    progress: noop,
    step: (run) => run(),
    stepAsync: (run) => run(),
    pause: () => Promise.resolve(),
    ...overrides
  }
}

/** How long one step may hold the main thread, in milliseconds, so a frame still fits around it. */
export const TASK_STEP_BUDGET_MS = 10

interface Scheduler {
  yield(): Promise<void>
}

function nativeScheduler(): Scheduler | null {
  const scheduler: unknown = Reflect.get(globalThis, 'scheduler')
  if (typeof scheduler !== 'object' || scheduler === null) return null
  const yieldFn: unknown = Reflect.get(scheduler, 'yield')
  return typeof yieldFn === 'function'
    ? { yield: () => Reflect.apply(yieldFn, scheduler, []) }
    : null
}

/**
 * Resolves on a later turn of the event loop, after input waiting for one: `scheduler.yield()`
 * where the engine has it, which keeps the work's priority, otherwise a message to a channel,
 * which unlike a timer is never clamped to 4 ms.
 */
export function yieldToEventLoop(): Promise<void> {
  const scheduler = nativeScheduler()
  if (scheduler) return scheduler.yield()
  if (typeof MessageChannel === 'undefined') {
    return new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  }
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })
}

export interface SlicedOptions {
  /** How long each step may run; `TASK_STEP_BUDGET_MS` by default. */
  budgetMs?: number
  /** Called after each step with how many items are done. */
  onProgress?: (done: number, total: number) => void
}

/**
 * Runs `each` over `items` in steps of about `budgetMs` each, pausing between them, and stops
 * with the signal's reason once the run is cancelled. Every step does at least one item.
 */
export async function forEachSliced<T>(
  items: readonly T[],
  each: (item: T, index: number) => void,
  run: TaskRun,
  options: SlicedOptions = {}
): Promise<void> {
  const budget = options.budgetMs ?? TASK_STEP_BUDGET_MS
  let index = 0
  /** Runs items until the budget is spent; returns where the next step starts. */
  const slice = (start: number): number => {
    const deadline = performance.now() + budget
    let next = start
    do {
      each(items[next], next)
      next++
    } while (next < items.length && performance.now() < deadline)
    return next
  }
  while (index < items.length) {
    run.signal?.throwIfAborted()
    const start = index
    index = run.step(() => slice(start))
    options.onProgress?.(index, items.length)
    if (index < items.length) await run.pause()
  }
}

/**
 * Splits work of known parts into one progress fraction: each part has a weight, and reports
 * its own fraction while it runs.
 */
export function weightedProgress<K extends string>(
  run: Pick<TaskRun, 'progress'>,
  weights: Readonly<Record<K, number>>
): (part: K, fraction?: number) => void {
  const parts = Object.keys(weights) as K[]
  const total = parts.reduce((sum, part) => sum + weights[part], 0)
  return (part, fraction = 0) => {
    let before = 0
    for (const other of parts) {
      if (other === part) break
      before += weights[other]
    }
    const share =
      total > 0 ? (before + weights[part] * Math.min(1, Math.max(0, fraction))) / total : 0
    run.progress({ step: part, fraction: share })
  }
}
