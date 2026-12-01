import type { Rect } from '@lawha/scene-graph/primitives'

/** Where two rectangles overlap; a shared edge is an empty overlap, and apart is `null`. */
export function intersectRects(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  if (right < x || bottom < y) return null
  return { x, y, width: right - x, height: bottom - y }
}
