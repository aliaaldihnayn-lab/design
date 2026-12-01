import type { ReadWarning } from '@lawha/core/io'

import { notificationMessages } from '@/app/i18n/notifications'
import { toast } from '@/app/shell/ui'

/** How each kind of warning is said; a new kind must say itself before this compiles. */
const SAY_WARNING: Record<ReadWarning['code'], (warning: ReadWarning) => void> = {
  'pdf-page-limit': (warning) => {
    const [read = '', total = ''] = (warning.subject ?? '').split('/')
    toast.warning(notificationMessages.get().pdfPageLimit({ read, total }))
  }
}

/** Says what a file held that did not come in, in the app's language. */
export function warnReadDocument(warnings: readonly ReadWarning[] = []): void {
  for (const warning of warnings) SAY_WARNING[warning.code](warning)
}
