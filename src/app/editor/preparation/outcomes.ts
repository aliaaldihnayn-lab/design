import { recordPreparationOutcome } from '@/app/diagnostics'
import type { EditorPreparationEventEmitter } from '@/app/editor/preparation/events'
import type { EditorPreparationKind, EditorPreparationPhase } from '@/app/editor/preparation/types'

/** Records how each of a tab's preparations ended, with its last phase and how long it took. */
export function recordPreparationOutcomes(events: EditorPreparationEventEmitter): void {
  const preparationLifecycle = new Map<
    number,
    {
      kind: EditorPreparationKind
      phase: EditorPreparationPhase
      startedAt: number
    }
  >()
  events.on('preparation:started', (preparation) => {
    preparationLifecycle.set(preparation.id, {
      kind: preparation.kind,
      phase: preparation.phase,
      startedAt: preparation.startedAt
    })
  })
  events.on('preparation:updated', (preparation) => {
    const lifecycle = preparationLifecycle.get(preparation.id)
    if (lifecycle) lifecycle.phase = preparation.phase
  })
  events.on('preparation:finished', (result) => {
    const lifecycle = preparationLifecycle.get(result.id)
    if (!lifecycle) return
    recordPreparationOutcome({
      kind: result.kind,
      outcome: result.status,
      cancellationReason: result.status === 'cancelled' ? result.reason : null,
      failureCode: null,
      terminalPhase: lifecycle.phase,
      durationMs: performance.now() - lifecycle.startedAt
    })
    preparationLifecycle.delete(result.id)
  })
  events.on('preparation:failed', (failure) => {
    const lifecycle = preparationLifecycle.get(failure.id)
    if (!lifecycle) return
    recordPreparationOutcome({
      kind: failure.kind,
      outcome: 'failed',
      cancellationReason: null,
      failureCode: failure.code,
      terminalPhase: lifecycle.phase,
      durationMs: performance.now() - lifecycle.startedAt
    })
    preparationLifecycle.delete(failure.id)
  })
}
