import { ref, shallowRef } from 'vue'

/** What the Help dialog shows when it opens: an article, or a search. */
export interface HelpTarget {
  slug?: string
  anchor?: string
  query?: string
}

/** Whether the in-app Help Center is open. One per window, like Settings. */
export const helpDialogOpen = ref(false)
/** The article or search it last opened on, read by the dialog when it opens. */
export const helpDialogTarget = shallowRef<HelpTarget>({})

/** Opens the Help Center, on an article (a contextual "?" link) or a search when given one. */
export function openHelp(target: HelpTarget = {}): void {
  helpDialogTarget.value = target
  helpDialogOpen.value = true
}
