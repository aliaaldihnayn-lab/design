import * as v from 'valibot'

/**
 * What layers must share with the selection to count as similar, as Illustrator's Select › Same
 * and Figma's Select matching layers compare them. Several criteria combine with AND.
 */
export const SIMILAR_CRITERIA = [
  'type',
  'font',
  'font-face',
  'font-size',
  'fill',
  'stroke',
  'text-style',
  'effect-style',
  'component',
  'name'
] as const

/** Where similar layers are looked for: the current page, or the frame around the selection. */
export const SIMILAR_SCOPES = ['page', 'parent'] as const

/**
 * What a marquee picks: everything, layers like the selection, or one family of layers at any
 * depth, skipping whatever else the area overlaps.
 */
export const SELECT_ONLY_FILTERS = [
  'all',
  'same',
  'text',
  'shapes',
  'images',
  'frames',
  'components'
] as const

export const similarCriterionSchema = v.picklist(SIMILAR_CRITERIA)
export const similarScopeSchema = v.picklist(SIMILAR_SCOPES)
export const selectOnlyFilterSchema = v.picklist(SELECT_ONLY_FILTERS)
