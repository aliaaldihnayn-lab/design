import { tasksMessages } from '@lawha/vue/i18n'

import type { EditorPreparationController } from '@/app/editor/preparation/controller'
import type { EditorPreparationEventEmitter } from '@/app/editor/preparation/events'
import type {
  EditorPreparation,
  EditorPreparationKind,
  EditorPreparationPhase
} from '@/app/editor/preparation/types'
import { createDeferred, type Deferred } from '@/app/runtime/deferred'
import {
  TaskCancelledError,
  tasks as windowTasks,
  type TaskHandle,
  type TaskManager
} from '@/app/tasks'

/** Preparations that read a document in, which the person waits on and may want to stop. */
const TRACKED_KINDS: ReadonlySet<EditorPreparationKind> = new Set([
  'document-open',
  'document-reload',
  'recovery-restore',
  'storage-open',
  'dom-import'
])

/** How long a preparation runs before it shows as a task, so quick opens leave the list alone. */
export const PREPARATION_TASK_DELAY_MS = 400

/** The task step each preparation phase reports as (`taskStepLabel`). */
const PHASE_STEPS: Record<EditorPreparationPhase, string> = {
  reading: 'reading-file',
  decoding: 'decoding',
  materializing: 'placing',
  'populating-page': 'placing',
  'resolving-fonts': 'fonts',
  'resolving-fallbacks': 'fonts',
  layout: 'layout',
  'drawing-shaders': 'drawing',
  'preparing-render': 'drawing'
}

function report(handle: TaskHandle, preparation: EditorPreparation) {
  const { progress } = preparation
  handle.report({
    step: PHASE_STEPS[preparation.phase],
    fraction: progress && progress.total > 0 ? progress.completed / progress.total : null
  })
}

/**
 * Shows each document a tab reads in that takes a while as a task: its phase and progress, and
 * a cancel that stops the reading as the tab's own cancel does.
 */
export function trackPreparationTasks(
  events: EditorPreparationEventEmitter,
  controller: Pick<EditorPreparationController, 'cancelActive'>,
  options: { tasks?: TaskManager; delayMs?: number } = {}
): () => void {
  const manager = options.tasks ?? windowTasks
  const delay = options.delayMs ?? PREPARATION_TASK_DELAY_MS
  const running = new Map<
    number,
    {
      latest: EditorPreparation
      handle: TaskHandle | null
      timer: ReturnType<typeof setTimeout> | null
      ended: Deferred<undefined>
    }
  >()

  function start(id: number) {
    const entry = running.get(id)
    if (!entry) return
    entry.timer = null
    const name = entry.latest.subject ?? ''
    void manager
      .run({ title: tasksMessages.get().openDocument({ name }) }, (handle) => {
        entry.handle = handle
        report(handle, entry.latest)
        handle.signal.addEventListener('abort', () => controller.cancelActive('user'), {
          once: true
        })
        return entry.ended.promise
      })
      .catch(() => {
        // The task records the failure; the tab shows its own.
      })
  }

  function end(id: number, outcome: Error | null) {
    const entry = running.get(id)
    if (!entry) return
    running.delete(id)
    if (entry.timer) clearTimeout(entry.timer)
    if (outcome) entry.ended.reject(outcome)
    else entry.ended.resolve(undefined)
  }

  const unsubscribe = [
    events.on('preparation:started', (preparation) => {
      if (!TRACKED_KINDS.has(preparation.kind)) return
      const ended = createDeferred<undefined>()
      // Nobody waits on a preparation that ends before its task shows.
      ended.promise.catch(() => undefined)
      running.set(preparation.id, {
        latest: preparation,
        handle: null,
        timer: setTimeout(() => start(preparation.id), delay),
        ended
      })
    }),
    events.on('preparation:updated', (preparation) => {
      const entry = running.get(preparation.id)
      if (!entry) return
      entry.latest = preparation
      if (entry.handle) report(entry.handle, preparation)
    }),
    events.on('preparation:finished', (result) => {
      end(result.id, result.status === 'cancelled' ? new TaskCancelledError() : null)
    }),
    events.on('preparation:failed', (failure) => end(failure.id, new Error(failure.message)))
  ]

  return () => {
    for (const stop of unsubscribe) stop()
    for (const id of running.keys()) end(id, new TaskCancelledError())
  }
}
