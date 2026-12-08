import * as v from 'valibot'

import {
  LAYER_APPEARANCE,
  LAYER_KINDS,
  LAYER_STATES,
  LayerFilterIndex,
  emptyLayerFilter
} from '#core/layers/filter'
import { findSimilarLayers, similarCriterionSchema, similarScopeSchema } from '#core/layers/similar'
import { defineTool, toolNumber } from '#core/tools/schema'

const DEFAULT_LIMIT = 500

export const findLayers = defineTool({
  name: 'find_layers',
  description:
    'Find layers the way the layers panel filter does and return their node IDs. Categories ' +
    'combine with AND, values inside one category with OR: fonts ["Cairo","Inter"] with kinds ' +
    '["text"] finds text drawn in either font, including text where only some ranges use it. ' +
    'Set facets to also list the fonts (with faces, counts and missing ones), fill colours, ' +
    'styles and kinds in scope, to choose values from.',
  execution: { kind: 'sync', mutation: 'none' },
  input: v.strictObject({
    name: v.optional(
      v.pipe(
        v.string(),
        v.description(
          'Text the layer name contains, case-insensitive; Arabic matches without diacritics'
        )
      )
    ),
    regex: v.optional(
      v.pipe(v.boolean(), v.description('Read name as a case-insensitive regular expression'))
    ),
    kinds: v.optional(
      v.pipe(
        v.array(v.picklist(LAYER_KINDS)),
        v.description('Layer kinds; image, mask and slice apply beside the type')
      )
    ),
    fonts: v.optional(
      v.pipe(
        v.array(
          v.strictObject({
            family: v.pipe(v.string(), v.minLength(1), v.description('Font family')),
            style: v.optional(
              v.pipe(v.string(), v.description('Face name such as "Bold"; any face if omitted'))
            )
          })
        ),
        v.description('Fonts text layers draw in')
      )
    ),
    fill_colors: v.optional(
      v.pipe(v.array(v.string()), v.description('Solid fill colours, such as "#FF0000"'))
    ),
    appearance: v.optional(
      v.pipe(
        v.array(v.picklist(LAYER_APPEARANCE)),
        v.description('Visible stroke, visible effects, or any variable binding')
      )
    ),
    style_ids: v.optional(
      v.pipe(v.array(v.string()), v.description('Shared style IDs the layer or its text uses'))
    ),
    states: v.optional(
      v.pipe(
        v.array(v.picklist(LAYER_STATES.filter((state) => state !== 'recent'))),
        v.description(
          'Hidden or locked (itself or by an ancestor), interactions, stories, comments'
        )
      )
    ),
    scope: v.optional(
      v.pipe(
        v.picklist(['page', 'document']),
        v.description('Search the current page (default) or every page')
      )
    ),
    facets: v.optional(
      v.pipe(v.boolean(), v.description('Also list the fonts, colours, styles and kinds in scope'))
    ),
    limit: v.optional(
      toolNumber(
        v.pipe(
          v.number(),
          v.integer(),
          v.minValue(1),
          v.description(
            `Most layers to describe; count is always the total. Default ${DEFAULT_LIMIT}`
          )
        )
      )
    )
  }),
  execute: (figma, args) => {
    const graph = figma.graph
    const index = new LayerFilterIndex(graph, args.scope ?? 'page', figma.currentPage.id)
    const result = index.query({
      ...emptyLayerFilter(),
      name: args.name ?? '',
      regex: args.regex ?? false,
      kinds: args.kinds ?? [],
      fonts: args.fonts ?? [],
      fills: args.fill_colors ?? [],
      appearance: args.appearance ?? [],
      styles: args.style_ids ?? [],
      states: args.states ?? []
    })
    if (result.nameError) return { error: `Invalid name pattern: ${result.nameError}` }
    const limit = args.limit ?? DEFAULT_LIMIT
    const nodes = result.matches.slice(0, limit).flatMap((id) => {
      const node = graph.getNode(id)
      return node ? [{ id, name: node.name, type: node.type, page: result.pages.get(id) }] : []
    })
    return {
      count: result.matches.length,
      ids: result.matches.slice(0, limit),
      nodes,
      truncated: result.matches.length > limit,
      ...(args.facets ? { facets: index.facets() } : {})
    }
  }
})

export const selectSimilar = defineTool({
  name: 'select_similar',
  description:
    'Select the layers like the template layers (the selection, or node_ids), as Figma’s Select ' +
    'matching layers and Illustrator’s Select › Same do. Criteria combine with AND and each must ' +
    'hold against one template: ["type"] selects every text when a text is the template, ' +
    '["font","font-size"] text in its font at its size. Searches at any depth on the current ' +
    'page, or only in each template’s parent frame, or only in an area; hidden and locked ' +
    'layers are left out. Returns the selected ids.',
  execution: { kind: 'sync', mutation: 'view' },
  input: v.strictObject({
    criteria: v.optional(
      v.pipe(
        v.array(similarCriterionSchema),
        v.minLength(1),
        v.description(
          'What must match: type, font, font-face (family and weight), font-size, fill, stroke, ' +
            'text-style, effect-style, component (instances of the same main component), name. ' +
            'Default ["type"]'
        )
      )
    ),
    node_ids: v.optional(
      v.pipe(
        v.array(v.string()),
        v.minLength(1),
        v.description('Template layers; the current selection when omitted')
      )
    ),
    scope: v.optional(
      v.pipe(
        similarScopeSchema,
        v.description('page (default) or parent: only inside each template’s parent frame')
      )
    ),
    area: v.optional(
      v.pipe(
        v.strictObject({
          x: v.number(),
          y: v.number(),
          width: v.pipe(v.number(), v.minValue(0)),
          height: v.pipe(v.number(), v.minValue(0))
        }),
        v.description('Only layers whose drawn outline touches this canvas rectangle')
      )
    ),
    select: v.optional(
      v.pipe(v.boolean(), v.description('Set false to only list the matches. Default true'))
    )
  }),
  execute: (figma, args) => {
    const templates = args.node_ids ?? figma.currentPage.selection.map((node) => node.id)
    if (templates.length === 0) {
      return { error: 'Nothing to match: select layers or pass node_ids' }
    }
    const missing = templates.filter((id) => !figma.graph.getNode(id))
    if (missing.length === templates.length) {
      return { error: `No layer found for ${missing.join(', ')}` }
    }
    const ids = findSimilarLayers(figma.graph, templates, args.criteria ?? ['type'], {
      pageId: figma.currentPage.id,
      scope: args.scope ?? 'page',
      area: args.area
    })
    if (ids.length > 0 && args.select !== false) {
      figma.currentPage.selection = ids.flatMap((id) => figma.getNodeById(id) ?? [])
    }
    return { count: ids.length, ids, ...(missing.length > 0 ? { missing } : {}) }
  }
})
