import { shallowRef, type Ref } from 'vue'

import { askHelp, type HelpAskOutcome } from './ask/client'
import type { HelpLocale, HelpSource } from './types'

export type HelpAnswerStatus = 'idle' | 'answering' | HelpAskOutcome

/** One AI answer at a time: asking again or stopping ends the answer that is streaming. */
export function useHelpAnswer(options: { endpoint: Ref<string>; locale: Ref<HelpLocale> }) {
  const text = shallowRef('')
  const sources = shallowRef<HelpSource[]>([])
  const status = shallowRef<HelpAnswerStatus>('idle')
  let controller: AbortController | null = null

  async function ask(question: string): Promise<void> {
    const trimmed = question.trim()
    if (trimmed.length < 2) return
    controller?.abort()
    const current = new AbortController()
    controller = current
    text.value = ''
    sources.value = []
    status.value = 'answering'
    const outcome = await askHelp(trimmed, {
      locale: options.locale.value,
      endpoint: options.endpoint.value,
      signal: current.signal,
      onSources: (found) => {
        if (controller === current) sources.value = found
      },
      onDelta: (delta) => {
        if (controller === current) text.value += delta
      }
    })
    if (controller === current) {
      status.value = outcome
      controller = null
    }
  }

  function stop(): void {
    controller?.abort()
    controller = null
    if (status.value === 'answering') status.value = 'done'
  }

  function reset(): void {
    stop()
    text.value = ''
    sources.value = []
    status.value = 'idle'
  }

  return { text, sources, status, ask, stop, reset }
}
