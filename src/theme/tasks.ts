/** The Tasks indicator in the tab bar and the list its popover shows. */
const tasksTheme = {
  slots: {
    trigger:
      'ms-auto me-1.5 flex h-6 shrink-0 cursor-pointer touch-manipulation items-center gap-1.5 self-center rounded px-2 text-[11px] text-muted transition-colors outline-none hover:bg-hover hover:text-surface focus-visible:ring-1 focus-visible:ring-panel-focus data-running:text-surface',
    triggerIcon: 'size-3.5 shrink-0',
    spinner: 'size-3.5 shrink-0 motion-safe:animate-spin',
    triggerBar: 'w-12',
    content: 'w-80 max-w-[calc(100vw-1rem)] p-0',
    header:
      'flex items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs font-medium',
    list: 'flex max-h-80 flex-col overflow-y-auto py-1',
    item: 'flex items-start gap-2 px-3 py-2',
    itemBody: 'flex min-w-0 flex-1 flex-col gap-1',
    itemTitle: 'truncate text-xs text-surface',
    itemMeta: 'flex items-center justify-between gap-2 text-[10px] text-muted tabular-nums',
    itemDetail: 'truncate',
    itemError: 'text-[10px] break-words text-error',
    statusIcon: 'mt-0.5 size-3.5 shrink-0',
    statusDone: 'mt-0.5 size-3.5 shrink-0 text-success',
    statusFailed: 'mt-0.5 size-3.5 shrink-0 text-error',
    statusCancelled: 'mt-0.5 size-3.5 shrink-0 text-muted',
    footer: 'flex justify-end border-t border-border px-2 py-1.5'
  }
} as const

export default tasksTheme
