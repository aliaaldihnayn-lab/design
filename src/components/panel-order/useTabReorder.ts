import { computed, ref } from 'vue'

import { localeDirection, useI18n } from '@lawha/vue/i18n'
import { useFlatReorderDrag } from '@lawha/vue/shared/drag'

import { moveOrderEntry, stepOrderEntry, type OrderList } from '@/app/editor/panel-order/use'

export interface TabReorderOptions {
  list: OrderList
  /** The tabs drawn in the row, in its order, which a drop lands among. */
  shown: () => readonly string[]
  /** The tabs the keyboard steps through, the ones in a More menu too; `shown` otherwise. */
  steps?: () => readonly string[]
  label: (id: string) => string
}

/**
 * Lets the tabs of a row be dragged into another order, or moved with Alt+← and Alt+→ while one
 * has focus. The arrows follow the reading direction, so in Arabic Alt+← moves a tab later.
 */
export function useTabReorder({ list, shown, steps = shown, label }: TabReorderOptions) {
  const { locale, panels } = useI18n()
  const rtl = computed(() => localeDirection(locale.value) === 'rtl')
  const announcement = ref('')
  const drag = useFlatReorderDrag({
    axis: 'horizontal',
    rtl: () => rtl.value,
    items: () => shown().map((id) => ({ id })),
    onMove: (id, index) => moveOrderEntry(list, shown(), id, index)
  })

  function setup(element: unknown, id: string) {
    drag.setupItem(element instanceof HTMLElement ? element : null, () => ({ id }))
  }

  function dropPosition(id: string): 'before' | 'after' | undefined {
    if (drag.instructionTargetId.value !== id) return undefined
    const operation = drag.instruction.value?.operation
    if (operation === 'reorder-before') return 'before'
    if (operation === 'reorder-after') return 'after'
    return undefined
  }

  /** The state attributes a tab draws its drag and drop line from. */
  function attrs(id: string) {
    return {
      'data-dragging': drag.draggingId.value === id || undefined,
      'data-drop': dropPosition(id)
    }
  }

  /** Handles Alt+arrow on a focused tab; true when it moved one, so the row's own keys stay out. */
  function onKeydown(event: KeyboardEvent, id: string): boolean {
    if (!event.altKey || (event.code !== 'ArrowLeft' && event.code !== 'ArrowRight')) return false
    const forward = (event.code === 'ArrowRight') !== rtl.value
    event.preventDefault()
    // The row's own arrow keys, on the same tab, would also move focus to the next one.
    event.stopImmediatePropagation()
    stepOrderEntry(list, steps(), id, forward ? 1 : -1)
    const order = steps()
    announcement.value = panels.value.movedItem({
      name: label(id),
      position: String(order.indexOf(id) + 1),
      count: String(order.length)
    })
    return true
  }

  return { setup, attrs, onKeydown, announcement }
}
