import { params } from '@nanostores/i18n'

import { i18n } from '#vue/i18n/create'

/** Long work that runs as a task while the person keeps working. */
export const tasksMessageDefaults = {
  title: 'Tasks',
  show: 'Show tasks',
  running: params('{count} running'),
  empty: 'No tasks yet',
  cancel: 'Cancel',
  cancelTask: params('Cancel {title}'),
  dismiss: params('Remove {title} from the list'),
  clearFinished: 'Clear finished',
  statusRunning: 'Running',
  statusDone: 'Done',
  statusFailed: 'Failed',
  statusCancelled: 'Cancelled',
  finished: params('{title} finished'),
  failed: params('{title} failed: {error}'),
  cancelled: params('{title} cancelled, nothing was changed'),
  stepWorking: 'Working…',
  stepReading: 'Reading the design',
  stepVariables: 'Creating variables',
  stepBindings: 'Linking layers to variables',
  stepDocs: 'Writing the documentation page',
  stepStyles: 'Creating text styles',
  stepComponents: 'Adding component sets',
  stepKit: 'Drawing the interactive kit',
  stepPreparing: 'Preparing',
  stepReadingFile: 'Reading the file',
  stepDecoding: 'Decoding',
  stepPlacing: 'Placing layers',
  stepFonts: 'Loading fonts',
  stepLayout: 'Laying out',
  stepDrawing: 'Drawing',
  stepWriting: 'Writing the file',
  stepTracing: 'Tracing the image',
  stepRemovingBackground: 'Removing the background',
  tool: params('Running {name}'),
  buildDesignSystem: 'Build design system',
  openDocument: params('Open {name}'),
  exportFile: params('Export {name}')
} as const

export const tasksMessages = i18n('tasks', tasksMessageDefaults)
