/**
 * The layers panel's search and filter: the search row, the chips of active filters, the result
 * row, and the filter popover's sections. Logical sides keep it right in Arabic.
 */
export default {
  slots: {
    bar: 'flex shrink-0 flex-col gap-1.5 border-b border-border px-2 pb-2',
    searchRow: 'flex items-center gap-1',
    search: 'min-w-0 flex-1',
    filterButton: 'relative data-[active=true]:text-primary',
    filterCount:
      'absolute -end-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-accent px-0.5 text-[9px] leading-none text-on-accent',
    chips: 'flex flex-wrap items-center gap-1',
    chip: 'flex h-5 max-w-full items-center gap-1 rounded-full border border-border bg-panel-field ps-2 pe-0.5 text-[10px] text-surface',
    chipLabel: 'min-w-0 truncate',
    chipSwatch: 'size-2.5 shrink-0 rounded-full border border-border',
    chipRemove:
      'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted hover:bg-hover hover:text-surface',
    clearAll:
      'h-5 cursor-pointer rounded px-1 text-[10px] text-muted hover:bg-hover hover:text-surface',
    results: 'flex items-center gap-1 text-[11px] text-muted',
    count: 'min-w-0 flex-1 truncate',
    error: 'min-w-0 flex-1 truncate text-error',
    popover:
      'flex max-h-[min(70vh,34rem)] w-72 flex-col overflow-hidden p-0 text-[11px] text-surface',
    popoverBody: 'scrollbar-thin flex flex-col gap-3 overflow-y-auto p-3',
    section: 'flex flex-col gap-1',
    sectionTitle: 'text-[10px] font-semibold tracking-wide text-muted uppercase',
    options: 'grid grid-cols-2 gap-x-2 gap-y-0.5',
    option:
      'flex min-w-0 cursor-pointer items-center gap-1.5 rounded px-1 py-0.5 hover:bg-hover data-[empty=true]:opacity-50',
    optionLabel: 'min-w-0 flex-1 truncate',
    optionCount: 'shrink-0 text-[10px] text-muted tabular-nums',
    fonts: 'flex max-h-52 flex-col gap-0.5 overflow-y-auto',
    fontRow: 'flex items-center gap-1',
    fontToggle:
      'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted hover:bg-hover data-[open=true]:rotate-90 rtl:data-[open=false]:rotate-180',
    faces: 'flex flex-col gap-0.5 ps-5',
    missing: 'shrink-0 text-warning',
    swatches: 'flex flex-wrap gap-1',
    swatch:
      'flex h-6 cursor-pointer items-center gap-1 rounded border border-border px-1 text-[10px] text-muted hover:bg-hover data-[active=true]:border-accent data-[active=true]:text-surface',
    swatchColor: 'size-3.5 rounded-sm border border-border',
    empty: 'text-muted'
  }
} as const
