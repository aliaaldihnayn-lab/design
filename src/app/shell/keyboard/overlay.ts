export const PICKER_SELECTOR = '[data-picker-content]'
/**
 * A layer that is open. A toolbar floating over the canvas (`data-floating-toolbar`), such as
 * FigJam's selection toolbar while the UI is hidden, stays open beside the canvas and keeps its
 * shortcuts working, Ctrl+\ to bring the UI back among them.
 */
const OPEN_LAYER_SELECTOR =
  '[data-dismissable-layer]:not([data-state="closed"]):not([data-floating-toolbar])'

/**
 * A popover, menu, or dialog that is open; one fading out after closing no longer counts.
 * `allowPickers` leaves out fill, stroke, and colour pickers, which undo and redo work through.
 */
export function hasOpenDismissableLayer(allowPickers = false): boolean {
  return [...document.querySelectorAll(OPEN_LAYER_SELECTOR)].some(
    (layer) => !(allowPickers && layer.closest(PICKER_SELECTOR))
  )
}
