import { expect, test } from 'bun:test'

import type { TaskProgressUpdate } from '@lawha/core/tasks'

import { createDeferred } from '@/app/runtime/deferred'
import { taskPart, taskRun, type TaskHandle } from '@/app/tasks'
import { createTaskManager } from '@/app/tasks/manager'

function recorder(): TaskHandle & { updates: TaskProgressUpdate[] } {
  const updates: TaskProgressUpdate[] = []
  const tasks = createTaskManager()
  let handle: TaskHandle | null = null
  void tasks.run({ title: 'Build' }, (task) => {
    handle = task
    return createDeferred<undefined>().promise
  })
  if (!handle) throw new Error('No task handle')
  const { task, signal } = handle
  return { task, signal, updates, report: (update) => updates.push(update) }
}

test('a part of a task maps its progress onto its share', () => {
  const handle = recorder()
  const second = taskPart(handle, 0.5, 1)
  second.report({ step: 'kit', fraction: 0.5 })
  second.report({ fraction: null })
  second.report({ step: 'kit' })
  expect(handle.updates).toEqual([
    { step: 'kit', fraction: 0.75 },
    { fraction: null },
    { step: 'kit', fraction: undefined }
  ])
})

test('a task’s run reports to it and runs steps where it is told', () => {
  const handle = recorder()
  const recorded: string[] = []
  const run = taskRun(handle, {
    step: (part) => {
      recorded.push('step')
      return part()
    },
    stepAsync: (part) => part()
  })
  expect(run.step(() => 7)).toBe(7)
  run.progress({ fraction: 0.2 })
  expect(recorded).toEqual(['step'])
  expect(handle.updates).toEqual([{ fraction: 0.2 }])
  expect(run.signal).toBe(handle.signal)
  expect(taskRun(handle).step(() => 'inline')).toBe('inline')
})
