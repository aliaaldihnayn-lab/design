import * as v from 'valibot'

/**
 * What a layer is, as the layers filter names it. A layer can be several at once: a rectangle
 * with an image fill that masks the layers above it is a rectangle, an image and a mask.
 */
export const LAYER_KINDS = [
  'frame',
  'section',
  'group',
  'component',
  'component-set',
  'instance',
  'text',
  'rectangle',
  'ellipse',
  'polygon',
  'line',
  'vector',
  'image',
  'mask',
  'slice',
  'sticky',
  'shape',
  'connector'
] as const

/** What a layer's appearance has, beside its fill colours and styles. */
export const LAYER_APPEARANCE = ['stroke', 'effects', 'variable'] as const

/** What state a layer is in or what is attached to it. */
export const LAYER_STATES = [
  'hidden',
  'locked',
  'interactions',
  'stories',
  'comments',
  'recent'
] as const

export const layerFontSelectorSchema = v.object({
  family: v.pipe(v.string(), v.minLength(1)),
  /** The face's name as its text names it ("Bold", "Semi Bold Italic"); any face when left out. */
  style: v.optional(v.string())
})

/**
 * Which layers to keep. Categories combine with AND; the values inside one category with OR, so
 * two fonts find text in either, and a font with a type finds text in that font only.
 */
export const layerFilterSchema = v.object({
  /** Text the layer's name contains, or a regular expression when `regex` is on. */
  name: v.optional(v.string(), ''),
  regex: v.optional(v.boolean(), false),
  kinds: v.optional(v.array(v.picklist(LAYER_KINDS)), []),
  fonts: v.optional(v.array(layerFontSelectorSchema), []),
  /** Solid fill colours as `#RRGGBB`, upper or lower case. */
  fills: v.optional(v.array(v.string()), []),
  appearance: v.optional(v.array(v.picklist(LAYER_APPEARANCE)), []),
  /** The ids of shared styles the layer, or a range of its text, uses. */
  styles: v.optional(v.array(v.string()), []),
  states: v.optional(v.array(v.picklist(LAYER_STATES)), [])
})

/** Where the filter looks: the current page, or every page of the document. */
export const layerFilterScopeSchema = v.picklist(['page', 'document'])
