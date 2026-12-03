import type { DesignDocument } from '@lawha/dom-css'
import { designDocumentToSceneGraph } from '@lawha/dom-css/scene-graph'
import type { SceneGraph } from '@lawha/scene-graph'

import { layoutAuthoredNodes } from '#core/layout'

import { vectorizeSVGImages } from './images'

/**
 * The layers a styled DOM describes, with the sizes and positions its layout implies. Styling
 * belongs to whoever has a CSS runtime, such as a browser or the headless runtime; building and
 * laying out the layers happens here for every caller. Safe to bundle for the browser.
 */
export function sceneGraphFromStyledHTML(
  styled: DesignDocument,
  options: { pageName?: string } = {}
): SceneGraph {
  const graph = designDocumentToSceneGraph(styled, { pageName: options.pageName })
  layoutAuthoredNodes(
    graph,
    graph.getPages().map((page) => page.id)
  )
  // After layout, which settles each image's box the SVG is fitted to.
  vectorizeSVGImages(graph)
  return graph
}
