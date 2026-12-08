import { computed, inject, provide, reactive, ref, type ComputedRef, type InjectionKey } from 'vue'

import { useFlatReorderDrag } from '@lawha/vue/shared/drag'

import { isPinnedSection, sortByOrder } from '@/app/editor/panel-order/model'
import { moveOrderEntry, stepOrderEntry, usePanelOrder } from '@/app/editor/panel-order/use'
import type { PanelSection, SectionTab } from '@/app/editor/properties-panel/tabs'

/** The Design panel's three bodies, each with its own copy of the sections it shares. */
export type SectionScope = 'single' | 'multi' | 'empty'

const SCOPES: readonly SectionScope[] = ['single', 'multi', 'empty']

type Drag = ReturnType<typeof useFlatReorderDrag>

export interface SectionReorder {
  /** Whether sections can be moved: only inside a tab, not in the mobile drawer's long list. */
  enabled: ComputedRef<boolean>
  /** Each shown section's place, for CSS `order`; pinned ones come first. */
  rank: (id: PanelSection) => number
  /** The movable sections shown, in their order. */
  shown: ComputedRef<PanelSection[]>
  drag: (scope: SectionScope) => Drag
  dragId: (scope: SectionScope, id: PanelSection) => string
  step: (id: PanelSection, step: -1 | 1) => void
  /** Records whether a body's section draws anything, so empty ones are passed over. */
  setDrawn: (scope: SectionScope, id: PanelSection, drawn: boolean) => void
  /** What a screen reader hears after a keyboard move. */
  announcement: { value: string }
}

const sectionReorderKey: InjectionKey<SectionReorder> = Symbol('section-reorder')

/**
 * Lets the sections of one tab be dragged by their handle or moved with Alt+↑ and Alt+↓. The
 * panel keeps its markup; each section's holder takes its place through CSS `order`.
 */
export function provideSectionReorder(
  tab: () => SectionTab | undefined,
  sections: () => ReadonlySet<PanelSection>
): SectionReorder {
  const order = usePanelOrder()
  const enabled = computed(() => tab() !== undefined)
  const sorted = computed(() => {
    const current = tab()
    return current ? order.sections(current) : []
  })
  // Sections that draw something in a body on screen; an empty one is no place to move to.
  const drawn = reactive(new Set<string>())
  const isDrawn = (id: PanelSection) => SCOPES.some((scope) => drawn.has(`${scope}:${id}`))
  const shown = computed(() =>
    sortByOrder(
      [...sections()].filter((id) => !isPinnedSection(id) && isDrawn(id)),
      sorted.value
    )
  )
  const dragId = (scope: SectionScope, id: PanelSection) => `${scope}:${id}`
  const sectionOf = (id: string) => shown.value.find((section) => id.endsWith(`:${section}`))

  function move(id: PanelSection, index: number) {
    const current = tab()
    if (current) moveOrderEntry({ kind: 'sections', tab: current }, shown.value, id, index)
  }

  const drags = new Map<SectionScope, Drag>(
    SCOPES.map((scope) => [
      scope,
      useFlatReorderDrag({
        items: () => shown.value.map((id) => ({ id: dragId(scope, id) })),
        onMove: (source, index) => {
          const id = sectionOf(source)
          if (id) move(id, index)
        }
      })
    ])
  )

  const reorder: SectionReorder = {
    enabled,
    rank: (id) => (isPinnedSection(id) ? -1 : Math.max(0, sorted.value.indexOf(id))),
    shown,
    drag: (scope) => {
      const drag = drags.get(scope)
      if (!drag) throw new Error(`No section drag for ${scope}`)
      return drag
    },
    dragId,
    step: (id, step) => {
      const current = tab()
      if (current) stepOrderEntry({ kind: 'sections', tab: current }, shown.value, id, step)
    },
    setDrawn: (scope, id, value) => {
      if (value) drawn.add(dragId(scope, id))
      else drawn.delete(dragId(scope, id))
    },
    announcement: ref('')
  }
  provide(sectionReorderKey, reorder)
  return reorder
}

export function useSectionReorder(): SectionReorder | undefined {
  return inject(sectionReorderKey, undefined)
}
