import { yieldToEventLoop, type TaskRun } from '@lawha/core/tasks'
import { tasksMessages } from '@lawha/vue/i18n'

import { createTaskManager, type TaskHandle } from './manager'

export {
  createTaskManager,
  FINISHED_TASKS_KEPT,
  TaskCancelledError,
  type SettledTask,
  type Task,
  type TaskHandle,
  type TaskManager,
  type TaskOptions,
  type TaskStatus
} from './manager'

/** The window's tasks, which the Tasks indicator lists. */
export const tasks = createTaskManager()

/** The steps long work reports, as `TaskRun.progress` names them, and the message naming each. */
const STEP_MESSAGES = {
  reading: 'stepReading',
  variables: 'stepVariables',
  bindings: 'stepBindings',
  docs: 'stepDocs',
  styles: 'stepStyles',
  components: 'stepComponents',
  kit: 'stepKit',
  preparing: 'stepPreparing',
  'reading-file': 'stepReadingFile',
  decoding: 'stepDecoding',
  placing: 'stepPlacing',
  fonts: 'stepFonts',
  layout: 'stepLayout',
  drawing: 'stepDrawing',
  writing: 'stepWriting',
  tracing: 'stepTracing',
  'removing-background': 'stepRemovingBackground'
} as const

type StepMessage = (typeof STEP_MESSAGES)[keyof typeof STEP_MESSAGES]

function isStep(step: string): step is keyof typeof STEP_MESSAGES {
  return Object.hasOwn(STEP_MESSAGES, step)
}

/** The person's words for a step a task reports; an unknown step reads as working. */
export function taskStepLabel(
  messages: Record<StepMessage | 'stepWorking', string>,
  step: string | null
): string {
  return step && isStep(step) ? messages[STEP_MESSAGES[step]] : messages.stepWorking
}

/** A task's title for a tool call, in the person's language. */
export function toolTaskTitle(name: string): string {
  const messages = tasksMessages.get()
  if (name === 'build_design_system') return messages.buildDesignSystem
  return messages.tool({ name })
}

/**
 * The `TaskRun` a task hands to its work: progress goes to the task, a cancel aborts it, and
 * steps go where `steps` records them, inline when nothing does.
 */
export function taskRun(
  handle: Pick<TaskHandle, 'signal' | 'report'>,
  steps?: Pick<TaskRun, 'step' | 'stepAsync'>
): TaskRun {
  return {
    signal: handle.signal,
    progress: (update) => handle.report(update),
    step: steps ? (run) => steps.step(run) : (run) => run(),
    stepAsync: steps ? (run) => steps.stepAsync(run) : (run) => run(),
    pause: yieldToEventLoop
  }
}

/**
 * A handle for one part of a task that runs several pieces of work in turn, mapping the part's
 * own progress onto its share, from `from` to `to`, of the task's.
 */
export function taskPart(handle: TaskHandle, from: number, to: number): TaskHandle {
  return {
    task: handle.task,
    signal: handle.signal,
    report(update) {
      const fraction = update.fraction
      handle.report({
        ...update,
        fraction:
          fraction === undefined || fraction === null ? fraction : from + fraction * (to - from)
      })
    }
  }
}
