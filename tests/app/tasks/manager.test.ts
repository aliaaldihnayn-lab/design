import { describe, expect, test } from 'bun:test'

import { createDeferred } from '@/app/runtime/deferred'
import { createTaskManager, FINISHED_TASKS_KEPT, type SettledTask } from '@/app/tasks/manager'

function clock() {
  let time = 0
  return { now: () => ++time }
}

describe('createTaskManager', () => {
  test('reports progress and steps while running, and finishes at full progress', async () => {
    const tasks = createTaskManager(clock())
    const gate = createDeferred<undefined>()
    const done = tasks.run({ title: 'Build' }, async (handle) => {
      handle.report({ step: 'bindings', fraction: 0.4 })
      handle.report({ fraction: 1.7 })
      await gate.promise
      return 42
    })
    const [task] = tasks.tasks
    expect(task).toMatchObject({ title: 'Build', status: 'running', step: 'bindings', fraction: 1 })
    gate.resolve(undefined)
    expect(await done).toBe(42)
    expect(task).toMatchObject({ status: 'done', fraction: 1 })
    expect(task.finishedAt).not.toBeNull()
  })

  test('progress reported after the task ended is ignored', async () => {
    const tasks = createTaskManager(clock())
    // Assigned inside the task, so its type must not narrow to null here.
    let late = null as ((fraction: number) => void) | null
    await tasks.run({ title: 'Export' }, async (handle) => {
      late = (fraction) => handle.report({ fraction, step: 'late' })
    })
    late?.(0.2)
    expect(tasks.tasks[0]).toMatchObject({ status: 'done', fraction: 1 })
    expect(tasks.tasks[0].step).toBeNull()
  })

  test('cancel aborts the work’s signal and ends the task as cancelled', async () => {
    const tasks = createTaskManager(clock())
    const settled: SettledTask[] = []
    tasks.onSettled((event) => settled.push(event))
    const done = tasks.run({ title: 'Build' }, async (handle) => {
      await new Promise<void>((_, reject) => {
        handle.signal.addEventListener('abort', () => reject(handle.signal.reason))
      })
    })
    expect(tasks.cancel(tasks.tasks[0].id)).toBe(true)
    expect(await done).toBeUndefined()
    expect(tasks.tasks[0].status).toBe('cancelled')
    expect(settled.map((event) => event.status)).toEqual(['cancelled'])
    // Ended work cannot be cancelled again.
    expect(tasks.cancel(tasks.tasks[0].id)).toBe(false)
  })

  test('work that ignores the signal still ends as cancelled', async () => {
    const tasks = createTaskManager(clock())
    const done = tasks.run({ title: 'Build' }, async (handle) => {
      tasks.cancel(handle.task.id)
      return 'finished anyway'
    })
    expect(await done).toBeUndefined()
    expect(tasks.tasks[0].status).toBe('cancelled')
  })

  test('a task that cannot stop refuses to be cancelled', async () => {
    const tasks = createTaskManager(clock())
    const gate = createDeferred<undefined>()
    const done = tasks.run({ title: 'Save', cancellable: false }, () => gate.promise)
    expect(tasks.cancel(tasks.tasks[0].id)).toBe(false)
    gate.resolve(undefined)
    await done
    expect(tasks.tasks[0].status).toBe('done')
  })

  test('a failure is recorded with its message and thrown on', async () => {
    const tasks = createTaskManager(clock())
    const settled: SettledTask[] = []
    tasks.onSettled((event) => settled.push(event))
    const done = tasks.run({ title: 'Import' }, async () => {
      throw new Error('Not a .fig file')
    })
    await expect(done).rejects.toThrow('Not a .fig file')
    expect(tasks.tasks[0]).toMatchObject({ status: 'failed', error: 'Not a .fig file' })
    expect(settled[0]).toMatchObject({ status: 'failed' })
  })

  test('lists running work first, newest first, then finished work by when it ended', async () => {
    const tasks = createTaskManager(clock())
    const first = createDeferred<undefined>()
    const second = createDeferred<undefined>()
    const a = tasks.run({ title: 'A' }, () => first.promise)
    const b = tasks.run({ title: 'B' }, () => second.promise)
    const c = tasks.run({ title: 'C' }, () => Promise.resolve())
    await c
    expect(tasks.tasks.map((task) => task.title)).toEqual(['B', 'A', 'C'])
    first.resolve(undefined)
    await a
    expect(tasks.tasks.map((task) => task.title)).toEqual(['B', 'A', 'C'])
    second.resolve(undefined)
    await b
    expect(tasks.tasks.map((task) => task.title)).toEqual(['B', 'A', 'C'])
    tasks.dismiss(tasks.tasks[1].id)
    expect(tasks.tasks.map((task) => task.title)).toEqual(['B', 'C'])
    tasks.clearFinished()
    expect(tasks.tasks).toHaveLength(0)
  })

  test('keeps a bounded number of finished tasks', async () => {
    const tasks = createTaskManager(clock())
    for (let index = 0; index < FINISHED_TASKS_KEPT + 5; index++)
      await tasks.run({ title: `Task ${index}` }, () => Promise.resolve())
    expect(tasks.tasks).toHaveLength(FINISHED_TASKS_KEPT)
    expect(tasks.tasks[0].title).toBe(`Task ${FINISHED_TASKS_KEPT + 4}`)
  })

  test('describes a finished task with what its work returned', async () => {
    const tasks = createTaskManager(clock())
    await tasks.run(
      { title: 'Build' },
      async () => 3,
      (count) => `${count} tokens`
    )
    expect(tasks.tasks[0].summary).toBe('3 tokens')
  })
})
