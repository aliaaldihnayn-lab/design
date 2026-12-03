<script setup lang="ts">
import { uniq } from 'es-toolkit'
import { TreeRoot } from 'reka-ui'
import { computed, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'

import type { SceneNode } from '@lawha/scene-graph'

import { useEditor } from '#vue/editor/context'
import { LAYER_OUTLINE_FIELDS, provideLayerTree } from '#vue/primitives/LayerTree/context'
import type {
  LayerNode,
  LayerSelectionMode,
  LayerTreeFilter,
  LayerTreeVirtualizer
} from '#vue/primitives/LayerTree/context'
import {
  buildLayerTreeModel,
  filterLayerItems,
  layerSelectionForTarget,
  patchLayerNode,
  visibleLayerRows
} from '#vue/primitives/LayerTree/model'
import { useLayerDrag } from '#vue/primitives/LayerTree/useLayerDrag'

const { indentPerLevel = 16, filter = null } = defineProps<{
  indentPerLevel?: number
  /** Keeps only a filter's matches and the ancestors that place them, or lists matches flat. */
  filter?: LayerTreeFilter | null
}>()

const emit = defineEmits<{
  select: [id: string, additive: boolean]
  toggleExpand: [id: string]
  toggleVisibility: [id: string]
  toggleLock: [id: string]
  rename: [id: string, name: string]
}>()

const editor = useEditor()
const items = ref<LayerNode[]>([])
const expanded = ref<string[]>([])
const treeVersion = ref(0)
const selectedIds = computed(() => editor.state.selectedIds)
const focused = ref(false)
let nodesById = new Map<string, LayerNode>()
/** The rows shown: every layer, or what the filter keeps. */
const displayItems = computed(() => {
  void treeVersion.value
  if (!filter) return items.value
  return filterLayerItems(editor.graph, items.value, nodesById, filter)
})
const visibleRows = computed(() => visibleLayerRows(displayItems.value, new Set(expanded.value)))
const filterContext = computed<ReadonlySet<string>>(() => filter?.context ?? new Set())
let virtualizer: LayerTreeVirtualizer | null = null
let selectionAnchorId: string | null = null
let applyingSelection = false

function expandNode(id: string) {
  if (!expanded.value.includes(id)) expanded.value = [...expanded.value, id]
}

const { draggingId, instruction, instructionTargetId, setupItem } = useLayerDrag(
  editor,
  indentPerLevel,
  expandNode
)

let rebuildPending = false
let rebuildToken = 0

function rebuildTree() {
  rebuildPending = false
  rebuildToken++
  const model = buildLayerTreeModel(editor.graph, editor.state.currentPageId)
  items.value = model.items
  nodesById = model.byId
  expanded.value = expanded.value.filter((id) => nodesById.has(id))
  treeVersion.value++
}

function scheduleTreeRebuild() {
  if (rebuildPending) return
  rebuildPending = true
  const token = ++rebuildToken
  queueMicrotask(() => {
    if (!rebuildPending || token !== rebuildToken) return
    rebuildTree()
  })
}

rebuildTree()

/**
 * A filter opens the ancestors of its matches so they show; clearing it gives back the layers
 * that were open before.
 */
let expandedBeforeFilter: string[] | null = null
function parentIds(nodes: readonly LayerNode[], into: string[] = []): string[] {
  for (const node of nodes) {
    if (!node.children?.length) continue
    into.push(node.id)
    parentIds(node.children, into)
  }
  return into
}
watch(
  () => filter,
  (next) => {
    if (!next) {
      if (expandedBeforeFilter) {
        expanded.value = expandedBeforeFilter.filter((id) => nodesById.has(id))
        expandedBeforeFilter = null
        // What was chosen while filtering stays in view.
        expandSelectionAncestors([...editor.state.selectedIds])
      }
      return
    }
    expandedBeforeFilter ??= expanded.value
    // Every kept layer with kept children opens, matches that hold matches included.
    if (!next.flat) expanded.value = uniq([...expanded.value, ...parentIds(displayItems.value)])
  },
  { immediate: true }
)

const PATCHABLE_NODE_KEYS = new Set<keyof SceneNode>([
  'name',
  'type',
  'layoutMode',
  'visible',
  'locked',
  'variableModes',
  'isMask',
  'fills',
  'strokes',
  ...LAYER_OUTLINE_FIELDS
])

/**
 * Whether a layer is the listed page or one of its rows. Changes anywhere else, such as a build
 * drawing thousands of layers on another page, leave the rows as they are.
 */
function listed(...ids: (string | null | undefined)[]): boolean {
  return ids.some((id) => !!id && (id === editor.state.currentPageId || nodesById.has(id)))
}

function patchTreeNode(id: string, changes: Partial<SceneNode>) {
  if (!listed(id)) return
  // A layout mode turns a layer's rows between front-most first and flow order.
  const reordersRows = 'layoutMode' in changes && !!nodesById.get(id)?.children?.length
  if ('childIds' in changes || 'parentId' in changes || reordersRows) {
    scheduleTreeRebuild()
    return
  }
  if (!(Object.keys(changes) as (keyof SceneNode)[]).some((key) => PATCHABLE_NODE_KEYS.has(key))) {
    return
  }
  const target = nodesById.get(id)
  const source = editor.graph.getNode(id)
  // The index holds the plain rows; writing through their reactive proxy updates every view of
  // them, including values a row derives and caches, such as its variable mode tags.
  if (target && source) patchLayerNode(reactive(target), source)
}

const rowRefs = new Map<string, HTMLElement>()

function setRowRef(id: string, el: HTMLElement | null) {
  if (el) rowRefs.set(id, el)
  else rowRefs.delete(id)
}

function expandSelectionAncestors(ids: readonly string[]) {
  const next = new Set(expanded.value)
  for (const id of ids) {
    let node = editor.graph.getNode(id)
    while (node?.parentId && node.parentId !== editor.state.currentPageId) {
      next.add(node.parentId)
      node = editor.graph.getNode(node.parentId)
    }
  }
  if (next.size !== expanded.value.length) expanded.value = [...next]
}

function scrollToNode(id: string) {
  void nextTick(() => {
    const index = visibleRows.value.findIndex((row) => row.node.id === id)
    if (index !== -1 && virtualizer) {
      virtualizer.scrollToIndex(index, { align: 'auto' })
      return
    }
    rowRefs.get(id)?.scrollIntoView({ block: 'nearest' })
  })
}

function onSelectionChanged(ids: string[]) {
  expandSelectionAncestors(ids)
  if (applyingSelection) return
  const visibleIds = new Set(visibleRows.value.map((row) => row.node.id))
  selectionAnchorId = ids.find((id) => visibleIds.has(id)) ?? null
  if (selectionAnchorId) scrollToNode(selectionAnchorId)
}

const unsubscribe = [
  editor.onEditorEvent('graph:replaced', rebuildTree),
  editor.onEditorEvent('page:changed', rebuildTree),
  editor.onEditorEvent('node:created', (node) => {
    if (listed(node.parentId)) scheduleTreeRebuild()
  }),
  editor.onEditorEvent('node:deleted', (id, parentId) => {
    if (listed(id, parentId)) scheduleTreeRebuild()
  }),
  editor.onEditorEvent('node:reparented', (id, from, to) => {
    if (listed(id, from, to)) scheduleTreeRebuild()
  }),
  editor.onEditorEvent('node:reordered', (id, parentId, _index, from) => {
    if (listed(id, parentId, from)) scheduleTreeRebuild()
  }),
  editor.onEditorEvent('node:updated', patchTreeNode),
  editor.onEditorEvent('selection:changed', onSelectionChanged)
]

onScopeDispose(() => {
  for (const stop of unsubscribe) stop()
})

function syncCanvasScope(nodeId: string) {
  const node = editor.graph.getNode(nodeId)
  if (!node) return
  let parentId = node.parentId
  while (parentId && parentId !== editor.state.currentPageId) {
    if (editor.graph.isContainer(parentId)) {
      editor.enterContainer(parentId)
      return
    }
    const parent = editor.graph.getNode(parentId)
    parentId = parent?.parentId ?? null
  }
  editor.state.enteredContainerId = null
}

/** The page a layer is on. */
function pageOf(id: string): string | null {
  let node = editor.graph.getNode(id)
  while (node && node.type !== 'CANVAS')
    node = node.parentId ? editor.graph.getNode(node.parentId) : undefined
  return node?.id ?? null
}

function select(id: string, selection: boolean | LayerSelectionMode) {
  // A flat filter list can hold layers on other pages: choosing one goes to its page.
  const pageId = pageOf(id)
  if (pageId && pageId !== editor.state.currentPageId) {
    void editor.switchPage(pageId).then(() => editor.select([id]))
    return
  }
  const mode = typeof selection === 'boolean' ? { additive: selection, range: false } : selection
  emit('select', id, mode.additive)
  const visibleIds = visibleRows.value.map((row) => row.node.id)
  const next = layerSelectionForTarget(
    visibleIds,
    editor.state.selectedIds,
    selectionAnchorId,
    id,
    mode
  )
  if (!mode.range) selectionAnchorId = id
  applyingSelection = true
  try {
    // Adding a layer goes through the editor, which drops its selected ancestors and descendants.
    if (mode.additive && !mode.range) editor.select([id], true)
    else editor.select([...next])
  } finally {
    applyingSelection = false
  }
  if (!mode.additive && !mode.range) syncCanvasScope(id)
  scrollToNode(id)
}

function toggleExpand(id: string) {
  emit('toggleExpand', id)
  const index = expanded.value.indexOf(id)
  if (index !== -1) expanded.value = expanded.value.filter((expandedId) => expandedId !== id)
  else expandNode(id)
}

function getKey(node: LayerNode) {
  return node.id
}

function getChildren(node: LayerNode) {
  return node.children
}

function setVirtualizer(next: LayerTreeVirtualizer) {
  virtualizer = next
}

const actions = {
  select,
  toggleExpand,
  setFocused: (value: boolean) => {
    focused.value = value
  },
  setVirtualizer
}

provideLayerTree({
  editor,
  items,
  expanded,
  visibleRows,
  filterContext,
  treeVersion,
  selectedIds,
  focused,
  indentPerLevel,
  draggingId,
  instruction,
  instructionTargetId,
  setupDrag: setupItem,
  select,
  toggleExpand,
  setFocused: actions.setFocused,
  setVirtualizer,
  toggleVisibility: (id: string) => {
    emit('toggleVisibility', id)
    editor.toggleNodeVisibility(id)
  },
  toggleLock: (id: string) => {
    emit('toggleLock', id)
    editor.toggleNodeLock(id)
  },
  rename: (id: string, name: string) => {
    emit('rename', id, name)
    editor.renameNode(id, name)
  },
  setRowRef
})
</script>

<template>
  <TreeRoot
    v-slot="{ flattenItems }"
    v-model:expanded="expanded"
    as="div"
    class="flex min-h-0 flex-1 flex-col overflow-hidden"
    :items="displayItems"
    :get-key="getKey"
    :get-children="getChildren"
  >
    <slot
      :items="displayItems"
      :flatten-items="flattenItems"
      :visible-rows="visibleRows"
      :filter-context="filterContext"
      :expanded="expanded"
      :tree-version="treeVersion"
      :selected-ids="selectedIds"
      :focused="focused"
      :dragging-id="draggingId"
      :instruction="instruction"
      :instruction-target-id="instructionTargetId"
      :actions="actions"
    />
  </TreeRoot>
</template>
