export default {
  slots: {
    root: 'flex h-full min-h-0 flex-col bg-panel text-surface',
    header: 'flex shrink-0 flex-col gap-2 border-b border-border p-3',
    searchRow: 'flex items-center gap-2',
    back: 'shrink-0',
    backIcon: 'size-4 rtl:-scale-x-100',
    body: 'min-h-0 flex-1 overflow-y-auto p-3',
    sectionTitle: 'mb-2 text-[11px] font-medium text-muted',
    categories: 'grid gap-3 @lg/help:grid-cols-2',
    category: 'rounded-lg border border-border p-3',
    categoryTitle: 'mb-1.5 text-xs font-semibold',
    articleLinks: 'flex flex-col gap-0.5',
    articleLink:
      'cursor-pointer rounded px-1.5 py-1 text-start text-xs text-muted outline-none hover:bg-hover hover:text-surface focus-visible:ring-1 focus-visible:ring-panel-focus',
    results: 'flex flex-col gap-1',
    result:
      'flex cursor-pointer flex-col gap-0.5 rounded-md px-2 py-1.5 text-start outline-none hover:bg-hover focus-visible:ring-1 focus-visible:ring-panel-focus',
    resultTitle: 'text-[13px] font-medium',
    resultHeading: 'text-[11px] text-accent',
    resultSnippet: 'line-clamp-2 text-xs text-muted',
    empty: 'px-2 py-6 text-center text-xs text-muted',
    article: 'flex flex-col gap-4',
    articleActions: 'flex flex-wrap items-center gap-2 border-t border-border pt-3',
    related: 'flex flex-wrap gap-1.5',
    relatedLink:
      'cursor-pointer rounded-full border border-border px-2.5 py-1 text-xs hover:bg-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-panel-focus',
    askForm: 'flex items-start gap-2',
    answer: 'mt-3 flex flex-col gap-3',
    answerStatus: 'text-xs text-muted',
    sources: 'flex flex-col gap-1 border-t border-border pt-2',
    disclaimer: 'text-[11px] text-muted'
  }
} as const
