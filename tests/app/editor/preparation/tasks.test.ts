import { describe, expect, test } from 'bun:test'

import { createEditorPreparationEvents } from '@/app/editor/preparation/events'
import { trackPreparationTasks } from '@/app/editor/preparation/tasks'
import type { EditorPreparation } from '@/app/editor/preparation/types'
import { createTaskManager } from '@/app/tasks/manager'

const wait = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
const settle = () => wait(5)

function preparation(patch: Partial<EditorPreparation> = {}): EditorPreparation {
  return {
    id: 1,
    kind: 'document-open',
    phase: 'reading',
    subject: 'Big.fig',
    detail: null,
    progress: null,
    startedAt: 0,
    ...patch
  }
}

function setup(delayMs = 0) {
  const events = createEditorPreparationEvents()
  const tasks = createTaskManager()
  let cancels = 0
  const stop = trackPreparationTasks(
    events,
    {
      cancelActive: () => {
        cancels++
      }
    },
    { tasks, delayMs }
  )
  return { events, tasks, stop, cancelled: () => cancels }
}

describe('trackPreparationTasks', () => {
  test('a document that takes a while to open shows as a task with its phase and progress', async () => {
    const { events, tasks } = setup()
    const started = preparation()
    events.emit('preparation:started', started)
    await settle()
    expect(tasks.tasks[0]).toMatchObject({
      status: 'running',
      step: 'reading-file',
      fraction: null
    })

    const decoding = preparation({
      phase: 'resolving-fonts',
      progress: { completed: 1, total: 4, unit: 'fonts' }
    })
    events.emit('preparation:updated', decoding, started)
    expect(tasks.tasks[0]).toMatchObject({ step: 'fonts', fraction: 0.25 })

    events.emit('preparation:finished', { id: 1, kind: 'document-open', status: 'completed' })
    await settle()
    expect(tasks.tasks[0].status).toBe('done')
  })

  test('cancelling the task stops the reading, and a failure fails it', async () => {
    const { events, tasks, cancelled } = setup()
    events.emit('preparation:started', preparation())
    await settle()
    tasks.cancel(tasks.tasks[0].id)
    expect(cancelled()).toBe(1)
    events.emit('preparation:finished', {
      id: 1,
      kind: 'document-open',
      status: 'cancelled',
      reason: 'user'
    })
    await settle()
    expect(tasks.tasks[0].status).toBe('cancelled')

    events.emit('preparation:started', preparation({ id: 2 }))
    await settle()
    events.emit('preparation:failed', {
      id: 2,
      kind: 'document-open',
      code: 'decode-failed',
      message: 'Not a .fig file',
      retryable: false
    })
    await settle()
    expect(tasks.tasks.find((task) => task.status === 'failed')?.error).toBe('Not a .fig file')
  })

  test('quick opens and page switches stay out of the list', async () => {
    const { events, tasks } = setup(50)
    events.emit('preparation:started', preparation())
    events.emit('preparation:finished', { id: 1, kind: 'document-open', status: 'completed' })
    events.emit('preparation:started', preparation({ id: 2, kind: 'page-switch' }))
    await wait(80)
    expect(tasks.tasks).toHaveLength(0)
  })
})
