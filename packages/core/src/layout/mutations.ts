import { uniq } from 'es-toolkit'

import type { SceneGraph, SceneNode } from '@lawha/scene-graph'
import { connectorsAffectedBy, layoutConnector } from '@lawha/scene-graph/connectors'
import {
  collectSceneMutation,
  mutationLayoutScopeIds,
  type SceneMutationImpact
} from '@lawha/scene-graph/mutation-impact'

import { computeAllLayouts, computeLayout } from '#core/layout'

/** Lays out a layer's subtree, then every auto-layout frame above it, which may hug it. */
/** The candidates no other candidate holds: a root inside another is laid out with it. */
export function outermostLayoutRoots(
  graph: Pick<SceneGraph, 'getNode'>,
  candidates: ReadonlySet<string>
): string[] {
  return [...candidates].filter((id) => {
    let parentId = graph.getNode(id)?.parentId ?? null
    while (parentId) {
      if (candidates.has(parentId)) return false
      parentId = graph.getNode(parentId)?.parentId ?? null
    }
    return true
  })
}

export function layoutNodeAndAncestors(graph: SceneGraph, id: string): void {
  const node = graph.getNode(id)
  if (!node) return

  computeAllLayouts(graph, id)

  let parent = node.parentId ? graph.getNode(node.parentId) : undefined
  while (parent) {
    if (parent.layoutMode !== 'NONE') {
      computeLayout(graph, parent.id)
    }
    parent = parent.parentId ? graph.getNode(parent.parentId) : undefined
  }
}

export function createLayoutRunner(getGraph: () => SceneGraph) {
  let batchDepth = 0
  const batched = new Set<string>()

  function runLayoutForNode(id: string) {
    if (batchDepth > 0) {
      batched.add(id)
      return
    }
    layoutNodeAndAncestors(getGraph(), id)
  }

  /**
   * Runs `edit`, laying out what its updates touched once it ends rather than after each: a
   * layer and its children updated one by one, as a resize commits them, lay the page out once.
   */
  function withBatchedLayout<T>(edit: () => T): T {
    batchDepth++
    try {
      return edit()
    } finally {
      batchDepth--
      if (batchDepth === 0 && batched.size > 0) {
        const graph = getGraph()
        const ids = new Set([...batched].filter((id) => graph.getNode(id)))
        batched.clear()
        for (const id of outermostLayoutRoots(graph, ids)) layoutNodeAndAncestors(graph, id)
      }
    }
  }

  function compactLayoutScope(impact: SceneMutationImpact): string[] {
    const graph = getGraph()
    return outermostLayoutRoots(
      graph,
      new Set(mutationLayoutScopeIds(impact).filter((id) => graph.getNode(id)))
    )
  }

  async function runMutationWithLayout<T>(
    operation: () => T | Promise<T>,
    fallbackId?: string,
    beforeLayout?: (result: T) => Promise<void> | void
  ): Promise<T> {
    const graph = getGraph()
    const { result, impact } = await collectSceneMutation(graph, operation)
    await beforeLayout?.(result)
    if (!runLayoutForImpact(impact) && fallbackId) computeAllLayouts(graph, fallbackId)
    return result
  }

  /**
   * Lays out what an edit touched, and routes again the connectors it moved; returns whether
   * there was anything to lay out.
   */
  function runLayoutForImpact(impact: SceneMutationImpact): boolean {
    const scopeIds = compactLayoutScope(impact)
    for (const id of scopeIds) runLayoutForNode(id)
    routeConnectors(impact)
    return scopeIds.length > 0
  }

  /**
   * Routes the connectors an edit moved. One created together with the layers it joins, as a
   * paste makes it, keeps the route it came with; one that joins layers already there routes to
   * them.
   */
  function routeConnectors(impact: SceneMutationImpact) {
    const graph = getGraph()
    const created = impact.createdNodeIds
    const joinsExisting = (connector: SceneNode) =>
      [connector.connectorStart?.nodeId, connector.connectorEnd?.nodeId].some(
        (id) => id && !created.has(id) && graph.getNode(id)
      )
    const connectors = [
      ...connectorsAffectedBy(graph, impact.changedNodeIds),
      ...[...created].flatMap((id) => {
        const node = graph.getNode(id)
        return node?.type === 'CONNECTOR' && joinsExisting(node) ? [node] : []
      })
    ]
    graph.withLayoutMutations(() => {
      for (const connector of uniq(connectors)) layoutConnector(graph, connector)
    })
  }

  return { runLayoutForNode, withBatchedLayout, runLayoutForImpact, runMutationWithLayout }
}
