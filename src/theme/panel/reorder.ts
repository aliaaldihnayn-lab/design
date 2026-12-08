/**
 * A panel section or tab a person can move: a grip shows at its start edge on hover or focus,
 * and a line marks where a dragged one would drop.
 */
export default {
  slots: {
    section:
      'group/section relative shrink-0 data-[dragging]:opacity-50 data-[drop]:after:pointer-events-none data-[drop]:after:absolute data-[drop]:after:inset-x-1 data-[drop]:after:z-10 data-[drop]:after:h-0.5 data-[drop]:after:rounded-full data-[drop]:after:bg-accent data-[drop=before]:after:top-0 data-[drop=after]:after:bottom-0',
    handle:
      'absolute start-0 top-2 z-10 flex h-4 w-3 cursor-grab items-center justify-center rounded-sm text-muted opacity-0 outline-none hover:bg-hover hover:text-surface focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-panel-focus group-hover/section:opacity-100 active:cursor-grabbing',
    tab: 'data-[dragging]:opacity-50 data-[drop]:before:pointer-events-none data-[drop]:before:absolute data-[drop]:before:inset-y-1 data-[drop]:before:w-0.5 data-[drop]:before:rounded-full data-[drop]:before:bg-accent data-[drop=before]:before:-start-0.5 data-[drop=after]:before:-end-0.5',
    live: 'sr-only'
  }
} as const
