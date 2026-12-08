import { noop } from 'es-toolkit'

import { createSceneMutationImpact, recordSceneMutations } from '@lawha/scene-graph/mutation-impact'
import type { UndoEntry } from '@lawha/scene-graph/undo'

import {
  isEmptyDocumentChange,
  restoreDocumentChange,
  unconflictedChange,
  type DocumentChange
} from '#core/editor/history/document-change'
import { recordEdit, recordEditAsync } from '#core/editor/history/edit'
import type { EditorContext } from '#core/editor/types'
import { createLayoutRunner } from '#core/layout/mutations'

export interface BackgroundEditOptions {
  /** The undo step's label. */
  label: string
  /** The page the edit is made from; it is recorded wherever in the document it lands. */
  pageId?: string
}

/**
 * A long edit made in steps while the person keeps working. Each step runs at once and is
 * recorded on its own, so what the person does between steps stays their own; once the work is
 * done its steps become one undo step, or are taken back if it stops.
 */
export interface BackgroundEdit {
  /** Runs one part of the edit and lays out what it touched. */
  step<T>(run: () => T): T
  /**
   * A part that awaits before it ends. It is recorded as a whole, so it should await only work
   * already under way, such as icons fetched before it, and not wait for the person.
   */
  stepAsync<T>(run: () => Promise<T>): Promise<T>
  /** Ends the edit as one undo step; false when it changed nothing. */
  commit(): boolean
  /** Takes back what the steps did, leaving later edits by anyone else as they are. */
  rollback(): void
  /** Whether a step that awaited let other work run meanwhile, which it then recorded too. */
  readonly interleaved: boolean
  /** Fields left as someone else changed them when steps were taken back. */
  readonly conflicts: number
}

/**
 * Puts a sequence of recorded steps back on one side, newest first when undoing, leaving fields
 * someone changed after a step as they are; returns how many it left.
 */
function restoreSteps(
  ctx: EditorContext,
  changes: readonly DocumentChange[],
  side: 'before' | 'after'
): number {
  let conflicts = 0
  const ordered = side === 'before' ? changes.toReversed() : changes
  for (const change of ordered) {
    const part = unconflictedChange(ctx.graph, change, side)
    conflicts += part.conflicts
    if (!isEmptyDocumentChange(part.change)) restoreDocumentChange(ctx, part.change, side)
  }
  return conflicts
}

/** The undo step of a finished edit, made apart from the edit's own scope (`edit.ts`). */
function backgroundStep(
  ctx: EditorContext,
  label: string,
  changes: readonly DocumentChange[]
): UndoEntry {
  return {
    label,
    forward: () => {
      restoreSteps(ctx, changes, 'after')
    },
    inverse: () => {
      restoreSteps(ctx, changes, 'before')
    }
  }
}

/** Resolves `true` once the event loop has had a turn, which a microtask chain never gives it. */
function turnSentinel(): { passed: () => boolean; stop: () => void } {
  if (typeof MessageChannel === 'undefined') return { passed: () => false, stop: noop }
  let passed = false
  const channel = new MessageChannel()
  channel.port1.onmessage = () => {
    passed = true
  }
  channel.port2.postMessage(null)
  return {
    passed: () => passed,
    stop: () => channel.port1.close()
  }
}

export function beginBackgroundEdit(
  ctx: EditorContext,
  options: BackgroundEditOptions
): BackgroundEdit {
  const pageId = options.pageId ?? ctx.state.currentPageId
  const changes: DocumentChange[] = []
  const layout = createLayoutRunner(() => ctx.graph)
  let open = true
  let interleaved = false
  let conflicts = 0

  const keep = (change: DocumentChange) => {
    if (!isEmptyDocumentChange(change)) changes.push(change)
  }
  // Steps write through the graph's methods, so each copies only what it touches.
  const recordOptions = {
    label: options.label,
    pageId,
    push: false,
    capture: 'touched' as const,
    onRecorded: keep
  }

  function assertOpen() {
    if (!open) throw new Error(`${options.label} has already ended`)
  }

  /** Runs `run` while its edits count as recorded, and lays out what it touched. */
  function withLayout<T>(run: () => T): T {
    const impact = createSceneMutationImpact()
    const unbind = recordSceneMutations(ctx.graph, impact)
    let result: T
    try {
      result = run()
    } finally {
      unbind()
    }
    layout.runLayoutForImpact(impact)
    return result
  }

  return {
    step(run) {
      assertOpen()
      const close = ctx.undo.openEdit()
      try {
        return recordEdit(ctx, recordOptions, () => withLayout(run))
      } finally {
        close()
      }
    },
    async stepAsync(run) {
      assertOpen()
      const sentinel = turnSentinel()
      try {
        // Recorded as a whole, as `recordEditAsync` records; like an agent's async edit, it
        // asks for one render at its end rather than one at every await, and lays out what it
        // touched then.
        return await recordEditAsync(ctx, recordOptions, () =>
          ctx.runMutationWithLayout(() => ctx.holdComponentSync(run))
        )
      } finally {
        if (sentinel.passed()) interleaved = true
        sentinel.stop()
      }
    },
    commit() {
      assertOpen()
      open = false
      if (changes.length === 0) return false
      ctx.undo.pushStep(backgroundStep(ctx, options.label, [...changes]))
      return true
    },
    rollback() {
      if (!open) return
      open = false
      conflicts += restoreSteps(ctx, changes, 'before')
      changes.length = 0
    },
    get interleaved() {
      return interleaved
    },
    get conflicts() {
      return conflicts
    }
  }
}
