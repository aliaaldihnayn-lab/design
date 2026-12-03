import { shallowReactive } from 'vue'

import type { TaskProgressUpdate } from '@lawha/core/tasks'

export type TaskStatus = 'running' | 'done' | 'failed' | 'cancelled'

/** Long work the person can watch, cancel, and keep working through. */
export interface Task {
  readonly id: number
  /** What the work is, already in the person's language. */
  title: string
  /** What the work names its current part, such as `bindings`; its front end names it. */
  step: string | null
  /** The share done, 0 to 1; `null` while it cannot be measured. */
  fraction: number | null
  status: TaskStatus
  /** Whether the person can stop it. */
  cancellable: boolean
  /** Why it failed, for the person to read. */
  error: string | null
  /** What a finished task says it did, already in the person's language. */
  summary: string | null
  readonly startedAt: number
  finishedAt: number | null
}

/** What starts a task. */
export interface TaskOptions {
  title: string
  /** Defaults to true; work that cannot stop part way says false. */
  cancellable?: boolean
}

/** The handle work holds while it runs. */
export interface TaskHandle {
  readonly task: Task
  readonly signal: AbortSignal
  report(update: TaskProgressUpdate): void
}

/** How a task ended, for a front end to announce. */
export interface SettledTask {
  task: Task
  status: Exclude<TaskStatus, 'running'>
}

/** Finished tasks the list keeps, newest first, beyond the ones still running. */
export const FINISHED_TASKS_KEPT = 20

/** The reason a cancelled task's signal aborts with, which ends it as cancelled. */
export class TaskCancelledError extends Error {
  constructor() {
    super('Cancelled')
    this.name = 'TaskCancelledError'
  }
}

function isCancellation(error: unknown, signal: AbortSignal): boolean {
  if (error instanceof TaskCancelledError) return true
  return (
    signal.aborted &&
    (error === signal.reason || (error instanceof DOMException && error.name === 'AbortError'))
  )
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

/**
 * Every task of the window: started, reported, cancelled, and ended here, and listed newest
 * first with running work ahead of finished work.
 */
export function createTaskManager(options: { now?: () => number } = {}) {
  const now = options.now ?? (() => Date.now())
  const tasks = shallowReactive<Task[]>([])
  const controllers = new Map<number, AbortController>()
  const listeners = new Set<(settled: SettledTask) => void>()
  let nextId = 0

  function order() {
    const running = tasks.filter((task) => task.status === 'running')
    const finished = tasks
      .filter((task) => task.status !== 'running')
      .toSorted((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
      .slice(0, FINISHED_TASKS_KEPT)
    tasks.splice(0, tasks.length, ...running.toSorted((a, b) => b.id - a.id), ...finished)
  }

  function settle(task: Task, status: Exclude<TaskStatus, 'running'>, patch: Partial<Task> = {}) {
    if (task.status !== 'running') return
    Object.assign(task, patch, { status, finishedAt: now() })
    if (status === 'done') task.fraction = 1
    controllers.delete(task.id)
    order()
    for (const listener of listeners) listener({ task, status })
  }

  /**
   * Runs `work` as a task. It resolves with the work's result, or `undefined` once the person
   * cancelled it; a failure is recorded on the task and thrown on to the caller.
   */
  async function run<T>(
    options: TaskOptions,
    work: (handle: TaskHandle) => Promise<T>,
    describe?: (result: T) => string | null
  ): Promise<T | undefined> {
    const controller = new AbortController()
    const task: Task = shallowReactive({
      id: ++nextId,
      title: options.title,
      step: null,
      fraction: null,
      status: 'running',
      cancellable: options.cancellable ?? true,
      error: null,
      summary: null,
      startedAt: now(),
      finishedAt: null
    })
    controllers.set(task.id, controller)
    tasks.unshift(task)
    order()
    const handle: TaskHandle = {
      task,
      signal: controller.signal,
      report(update) {
        if (task.status !== 'running') return
        if (update.step !== undefined) task.step = update.step
        if (update.fraction !== undefined) {
          task.fraction =
            update.fraction === null ? null : Math.min(1, Math.max(0, update.fraction))
        }
      }
    }
    try {
      const result = await work(handle)
      if (controller.signal.aborted) {
        settle(task, 'cancelled')
        return undefined
      }
      settle(task, 'done', { summary: describe?.(result) ?? null })
      return result
    } catch (error) {
      if (isCancellation(error, controller.signal)) {
        settle(task, 'cancelled')
        return undefined
      }
      settle(task, 'failed', { error: messageOf(error) })
      throw error
    }
  }

  /** Asks a running task to stop; its work ends it as cancelled once it does. */
  function cancel(id: number): boolean {
    const task = tasks.find((item) => item.id === id)
    const controller = controllers.get(id)
    if (!task || !controller || !task.cancellable || task.status !== 'running') return false
    controller.abort(new TaskCancelledError())
    return true
  }

  /** Removes a finished task from the list. */
  function dismiss(id: number) {
    const index = tasks.findIndex((task) => task.id === id && task.status !== 'running')
    if (index !== -1) tasks.splice(index, 1)
  }

  function clearFinished() {
    const running = tasks.filter((task) => task.status === 'running')
    tasks.splice(0, tasks.length, ...running)
  }

  /** Calls `listener` each time a task ends; returns its unsubscriber. */
  function onSettled(listener: (settled: SettledTask) => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  }

  return {
    tasks: tasks as readonly Task[],
    run,
    cancel,
    dismiss,
    clearFinished,
    onSettled
  }
}

export type TaskManager = ReturnType<typeof createTaskManager>
