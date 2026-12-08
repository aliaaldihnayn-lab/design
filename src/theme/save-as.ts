/** Save As: a file name, every format Lawha writes, and what the chosen one cannot keep. */
export default {
  slots: {
    stack: 'flex flex-col gap-4',
    field: 'flex flex-col gap-1.5',
    label: 'text-[11px] font-medium text-muted',
    group: 'mt-1 text-[11px] font-medium text-muted first:mt-0',
    choices: 'grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pe-1',
    choice:
      'group flex w-full items-center gap-2 rounded-lg border border-border bg-panel-field px-2.5 py-1.5 text-start outline-none hover:bg-panel-field-hover focus-visible:ring-2 focus-visible:ring-accent/50 data-[state=checked]:border-panel-focus data-[state=checked]:bg-panel-selected-muted',
    choiceLabel: 'min-w-0 flex-1 truncate text-xs text-surface',
    choiceExtension: 'shrink-0 font-mono text-[10px] text-muted',
    choiceMark:
      'size-3.5 shrink-0 rounded-full border border-border group-data-[state=checked]:border-4 group-data-[state=checked]:border-accent',
    note: 'text-[11px] leading-relaxed text-muted',
    losses: 'flex flex-col gap-1 ps-4 text-[11px] leading-relaxed text-surface',
    loss: 'list-disc',
    option: 'flex items-center gap-2 text-xs text-surface'
  }
} as const
