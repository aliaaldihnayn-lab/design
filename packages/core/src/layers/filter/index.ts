export * from './schema'
export * from './types'
export { usedTextFaces, type UsedTextFace } from './faces'
export { layerKinds } from './kinds'
export { layerNameMatcher, normalizeLayerName, type LayerNameMatcher } from './name'
export { readLayerFacts } from './facts'
export {
  LayerFilterIndex,
  RECENT_EDIT_MS,
  emptyLayerFilter,
  isLayerFilterActive,
  type LayerFilterIndexOptions
} from './layer-index'
