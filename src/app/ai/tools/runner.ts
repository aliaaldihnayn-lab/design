import {
  executeAtomicTool,
  isEmptyDocumentChange,
  type BackgroundEdit,
  type DocumentChange
} from '@lawha/core'
import type { FigmaAPI } from '@lawha/core/figma-api'
import type { TaskProgressUpdate } from '@lawha/core/tasks'
import {
  isAtomicTool,
  isTaskTool,
  toolChangesDocument,
  toolFailure,
  type ToolDef
} from '@lawha/core/tools'

import {
  AI_UNDO_PREFIX,
  markRunChange,
  moveRunToPage,
  recordRunBaseline,
  recordRunUndoEntry,
  type Run
} from '@/app/ai/reply/run'
import { AUTOMATION_UNDO_LABEL, loadAtomicToolFonts } from '@/app/automation/execution/editor'
import type { EditorStore } from '@/app/editor/active-store'
import { ensureGraphFonts } from '@/app/editor/fonts'
import { taskRun, tasks, toolTaskTitle, type TaskHandle } from '@/app/tasks'

import { recordToolChange } from './changes/capture'
import { createMutex } from './mutex'

/** The reply a call belongs to: its run, and the call's id in the reply's transcript. */
export interface ReplyCall {
  run: Run
  toolCallId: string
}

/** One call of an Lawha tool, from the built-in chat, a coding agent, or another client. */
export interface EditorToolCall {
  store: EditorStore
  figma: FigmaAPI
  def: ToolDef
  args: Record<string, unknown>
  /** The chat reply the call belongs to; a call from an outside client belongs to none. */
  reply?: ReplyCall | null
  /** What a call outside a reply labels its undo entry with, such as `Agent` or `WebMCP`. */
  source?: string
  signal?: AbortSignal
  /** False once the call's document closed, so a late edit is not drawn. */
  isLive?: () => boolean
  /** The task a long tool reports to; a task tool called without one starts its own. */
  task?: TaskHandle
  /**
   * The edit a task's tools share, which the task commits as one undo step; a task tool called
   * without one records its own.
   */
  edit?: BackgroundEdit
  /** Hears the progress of a task tool, as an MCP client does over the bridge. */
  onProgress?: (update: TaskProgressUpdate) => void
}

/** What a task tool the person cancelled answers. */
export const CANCELLED_CALL = 'Cancelled; nothing was changed.'

export const STOPPED_BEFORE_CALL = 'Stopped before this call ran; nothing was changed.'

/** Each document's edits run one at a time, since whole-page snapshots must not interleave. */
const editLocks = new WeakMap<EditorStore, () => Promise<() => void>>()

function editLock(store: EditorStore): () => Promise<() => void> {
  let lock = editLocks.get(store)
  if (!lock) {
    lock = createMutex()
    editLocks.set(store, lock)
  }
  return lock
}

/**
 * The page a call writes to: a parent or a replaced layer on another page puts the new layers
 * there, so that page lays out, loads their fonts, and records the change.
 */
function writtenPageId(figma: FigmaAPI, args: Record<string, unknown>): string {
  // As render places it: a replaced layer's parent wins over parent_id.
  const nodeId = args.replace_id ?? args.parent_id
  const page =
    typeof nodeId === 'string'
      ? figma.graph.closest(nodeId, (node) => node.type === 'CANVAS')
      : undefined
  return page?.id ?? figma.currentPageId
}

async function execute(call: EditorToolCall, pageId: string): Promise<unknown> {
  const { store, figma, def, args } = call
  return store.runMutationWithLayout(
    () => def.execute(figma, args, call.task ? taskRun(call.task) : undefined),
    pageId,
    async () => {
      const page = store.graph.getNode(pageId)
      if (page) await ensureGraphFonts(store.graph, page.childIds, store.renderer)
    }
  )
}

/** Records a reply's call once it ran: its undo entry, its change, and where its agent worked. */
async function recordReplyCall(
  call: EditorToolCall,
  reply: ReplyCall,
  change: DocumentChange,
  undoBefore: ReturnType<EditorStore['undo']['peekUndo']>,
  viewPageId: string
): Promise<void> {
  const { store, figma, def } = call
  const { run, toolCallId } = reply
  if (!isEmptyDocumentChange(change)) run.changedCalls.add(toolCallId)
  recordRunUndoEntry(store, run, { tool: def.name, toolCallId }, undoBefore)
  // View tools (selection, viewport, pages) cannot change the document.
  if (toolChangesDocument(def)) {
    try {
      recordToolChange(store, toolCallId, change)
    } catch (error) {
      // The change record is a review aid; the edit and its undo entry already stand.
      console.warn('Could not record AI tool change', error)
    }
    // The agent shows where it edited, even on another page; layers the result names refine
    // this once the call returns.
    markRunChange(store, change)
  }
  // `switch_page` moves the run, and the user's view with it.
  if (figma.currentPageId !== viewPageId) await moveRunToPage(store, run, figma.currentPageId)
}

async function loadPageFonts(store: EditorStore, pageId: string): Promise<void> {
  const page = store.graph.getNode(pageId)
  if (page) await ensureGraphFonts(store.graph, page.childIds, store.renderer)
}

/**
 * Runs a task tool in steps while the person keeps working: each step is recorded apart from
 * their edits, and the steps become one undo step once the tool ends, or are taken back when it
 * fails or is cancelled. A task that shares its edit across tools commits it itself.
 */
async function editInBackground(
  call: EditorToolCall,
  task: TaskHandle,
  label: string,
  pageId: string
): Promise<unknown> {
  const { store, figma, def, args } = call
  const owned = !call.edit
  const edit = call.edit ?? store.beginBackgroundEdit({ label, pageId })
  try {
    const result = await def.execute(figma, args, taskRun(task, edit))
    task.signal.throwIfAborted()
    await edit.stepAsync(() => loadPageFonts(store, pageId))
    if (owned) edit.commit()
    return result
  } catch (error) {
    if (owned) edit.rollback()
    throw error
  }
}

/** Runs an edit while its document's lock is held, and records it. */
async function editAndRecord(call: EditorToolCall, reply: ReplyCall | null): Promise<unknown> {
  const { store, figma, def, args } = call
  const viewPageId = figma.currentPageId
  const pageId = writtenPageId(figma, args)
  // A reply's first edit to a page keeps the whole page, which `changeBaseline` diffs.
  if (reply && toolChangesDocument(def) && !reply.run.baselines.has(pageId)) {
    recordRunBaseline(reply.run, store.snapshotPage(pageId))
  }
  const prefix = reply ? AI_UNDO_PREFIX : (call.source ?? AUTOMATION_UNDO_LABEL)
  const undoBefore = store.undo.peekUndo()
  const recorded: { change?: DocumentChange } = {}
  const options = {
    label: `${prefix}: ${def.name}`,
    pageId,
    onRecorded: (change: DocumentChange) => {
      recorded.change = change
    }
  }
  try {
    // A long tool from the person or an outside client edits in the background; a chat reply's
    // calls keep one recording each, which the reply reviews and reverts.
    if (!reply && call.task && isTaskTool(def)) {
      return await editInBackground(call, call.task, options.label, pageId)
    }
    if (isAtomicTool(def)) {
      // An atomic tool commits its own step at once; loading its fonts after is not part of it.
      const result = store.recordEdit({ ...options, push: false }, () =>
        executeAtomicTool(store, figma, def, args, {
          label: prefix,
          signal: call.signal,
          isLive: call.isLive
        })
      )
      await loadAtomicToolFonts(store, figma, args, { isLive: call.isLive })
      return result
    }
    return await store.recordEditAsync(options, () => execute(call, pageId))
  } finally {
    if (reply && recorded.change) {
      await recordReplyCall(call, reply, recorded.change, undoBefore, viewPageId)
    }
  }
}

/**
 * Runs one call of an Lawha tool. An edit runs alone in its document, is recorded as one
 * undo entry, and, for a call that belongs to a chat reply, joins the reply's run so the reply
 * can revert it and the transcript shows what it changed.
 */
export async function runEditorTool(call: EditorToolCall): Promise<unknown> {
  const { store, figma, def, args } = call
  if (isTaskTool(def) && !call.task) {
    const result = await tasks.run({ title: toolTaskTitle(def.name) }, (task) => {
      call.signal?.addEventListener('abort', () => tasks.cancel(task.task.id), { once: true })
      const { onProgress } = call
      const reported: TaskHandle = onProgress
        ? {
            ...task,
            report: (update) => {
              task.report(update)
              onProgress(update)
            }
          }
        : task
      return runEditorTool({ ...call, task: reported })
    })
    return result === undefined ? { error: CANCELLED_CALL } : result
  }
  if (!def.mutates) return def.execute(figma, args, call.task ? taskRun(call.task) : undefined)
  // Fonts load before the edit takes its turn, so an edit never waits on the network.
  try {
    await def.loadFonts(figma, args)
  } catch (error) {
    return toolFailure(error)
  }
  const reply = call.reply ?? null
  const release = await editLock(store)()
  // Whatever fails from here, the lock and the reply's count of running tools are released.
  let began = false
  try {
    // Cancelled while waiting for its turn, as a WebMCP call can be: nothing is edited.
    call.signal?.throwIfAborted()
    // Stopped while waiting for its turn: the reply is over, so nothing more is edited.
    if (reply && !reply.run.active) return { error: STOPPED_BEFORE_CALL }
    if (reply) {
      reply.run.beginTool()
      began = true
    }
    return await editAndRecord(call, reply)
  } finally {
    release()
    if (began) reply?.run.endTool()
  }
}
