import type { LayerAppearance, LayerKind, LayerState } from '@lawha/core/layers/filter'
import type { useLayersMessages } from '@lawha/vue/i18n'

type LayersMessages = ReturnType<typeof useLayersMessages>['value']
type MessageKey = {
  [Key in keyof LayersMessages]: LayersMessages[Key] extends string ? Key : never
}[keyof LayersMessages]

const KIND_KEYS = {
  frame: 'kindFrame',
  section: 'kindSection',
  group: 'kindGroup',
  component: 'kindComponent',
  'component-set': 'kindComponentSet',
  instance: 'kindInstance',
  text: 'kindText',
  rectangle: 'kindRectangle',
  ellipse: 'kindEllipse',
  polygon: 'kindPolygon',
  line: 'kindLine',
  vector: 'kindVector',
  image: 'kindImage',
  mask: 'kindMask',
  slice: 'kindSlice',
  sticky: 'kindSticky',
  shape: 'kindShape',
  connector: 'kindConnector'
} as const satisfies Record<LayerKind, MessageKey>

const APPEARANCE_KEYS = {
  stroke: 'appearanceStroke',
  effects: 'appearanceEffects',
  variable: 'appearanceVariable'
} as const satisfies Record<LayerAppearance, MessageKey>

const STATE_KEYS = {
  hidden: 'stateHidden',
  locked: 'stateLocked',
  interactions: 'stateInteractions',
  stories: 'stateStories',
  comments: 'stateComments',
  recent: 'stateRecent'
} as const satisfies Record<LayerState, MessageKey>

export function kindLabel(messages: LayersMessages, kind: LayerKind): string {
  return messages[KIND_KEYS[kind]]
}

export function appearanceLabel(messages: LayersMessages, flag: LayerAppearance): string {
  return messages[APPEARANCE_KEYS[flag]]
}

export function stateLabel(messages: LayersMessages, state: LayerState): string {
  return messages[STATE_KEYS[state]]
}

/** Adds `value` to a filter list, or takes it out when it is there. */
export function toggleIn<T>(list: T[], value: T, same: (a: T, b: T) => boolean = Object.is): void {
  const at = list.findIndex((item) => same(item, value))
  if (at === -1) list.push(value)
  else list.splice(at, 1)
}
