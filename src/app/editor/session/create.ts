import { shallowReactive } from 'vue'

import { createEditor } from '@lawha/core'
import { BUILTIN_IO_FORMATS, IORegistry } from '@lawha/core/io'
import { SceneGraph } from '@lawha/scene-graph'
import { createShaderRasterizer } from '@lawha/vue/canvas/surface'

import { useCollabIdentity } from '@/app/collab/identity'
import {
  getActiveEditorStore,
  setActiveEditorStore,
  useEditorStore
} from '@/app/editor/active-store'
import { resolveFigmaClipboardImages } from '@/app/editor/clipboard/figma-images'
import { loadFont } from '@/app/editor/fonts'
import { appIcons } from '@/app/editor/icons/provider'
import { createRecentPages } from '@/app/editor/pages/recent'
import { createCanvasPaneRegistry } from '@/app/editor/panes/registry'
import { createEditorPreparationController } from '@/app/editor/preparation/controller'
import {
  createEditorPreparationEvents,
  type EditorPreparationEventName,
  type EditorPreparationEvents
} from '@/app/editor/preparation/events'
import { recordPreparationOutcomes } from '@/app/editor/preparation/outcomes'
import { trackPreparationTasks } from '@/app/editor/preparation/tasks'
import { pageProgressUnit, type EditorPreparationHandle } from '@/app/editor/preparation/types'
import {
  createEditorComputedRefs,
  createEditorStoreModules,
  defineEditorStoreAccessors
} from '@/app/editor/session/modules'
import { bindEditorNotifications } from '@/app/editor/session/notifications'
import { scopedStoreFactory } from '@/app/editor/session/scope'
import { createInitialAppEditorState, type AppEditorState } from '@/app/editor/session/types'
import { notificationMessages } from '@/app/i18n/notifications'
import { createDeferred } from '@/app/runtime/deferred'
import { toast } from '@/app/shell/ui'
import { IS_BROWSER, IS_TAURI } from '@/constants'

export { EDITOR_TOOLS as TOOLS, TOOL_SHORTCUTS } from '@lawha/core'
export type { EditorToolDef as ToolDef, Tool } from '@lawha/core'

function buildEditorStore(initialGraph?: SceneGraph) {
  const graph = initialGraph ?? new SceneGraph()

  const state = shallowReactive<AppEditorState>(createInitialAppEditorState(graph.getPages()[0].id))

  const viewportSize = { width: 0, height: 0 }
  const editor = createEditor({
    graph,
    state,
    loadFont,
    icons: appIcons,
    shaderRasterizer: createShaderRasterizer(),
    resolveFigmaClipboardImages: IS_TAURI ? resolveFigmaClipboardImages : undefined,
    skipInitialGraphSetup: !!initialGraph,
    getUserName: () => useCollabIdentity().name.value,
    getViewportSize: () =>
      viewportSize.width > 0 && viewportSize.height > 0
        ? viewportSize
        : {
            width: IS_BROWSER ? window.innerWidth : 1920,
            height: IS_BROWSER ? window.innerHeight : 1080
          }
  })
  const canvasReadiness = createDeferred<undefined>()
  const io = new IORegistry(BUILTIN_IO_FORMATS)
  bindEditorNotifications(editor)

  if (initialGraph) {
    editor.subscribeToGraph()
  }

  const { selectedNodes, selectedNode, layerTree, disposeSelection } = createEditorComputedRefs(
    editor,
    state
  )
  // Mirror the document color space into app state so UI can react to it.
  const syncDocumentColorSpace = () => {
    state.documentColorSpace = editor.graph.documentColorSpace
  }
  syncDocumentColorSpace()
  const stopColorSpaceSync = editor.onEditorEvent(
    'document:color-space-changed',
    syncDocumentColorSpace
  )
  editor.onEditorEvent('graph:replaced', syncDocumentColorSpace)
  const recentPages = createRecentPages(editor)

  const preparationEvents = createEditorPreparationEvents()
  recordPreparationOutcomes(preparationEvents)
  const preparationController = createEditorPreparationController(state, preparationEvents)
  const stopPreparationTasks = trackPreparationTasks(preparationEvents, preparationController)
  const modules = createEditorStoreModules(editor, state, io, viewportSize, preparationController)

  // ─── Public API ───────────────────────────────────────────────
  // Spread all core Editor methods, then override getters and add app-specific.

  const panes = createCanvasPaneRegistry(state)

  async function switchPage(
    pageId: string,
    options: {
      preparation?: EditorPreparationHandle
      onProgress?: Parameters<typeof editor.switchPage>[1] extends infer Options
        ? Options extends { onProgress?: infer Progress }
          ? Progress
          : never
        : never
    } = {}
  ) {
    const page = editor.graph.getNode(pageId)
    const preparation =
      options.preparation ??
      preparationController.begin({
        kind: 'page-switch',
        phase: 'populating-page',
        subject: page?.name ?? null
      })
    const ownsPreparation = options.preparation === undefined
    let succeeded = false
    try {
      const prepared = await editor.preparePage(pageId, {
        signal: preparation.signal,
        onProgress: (progress) => {
          options.onProgress?.(progress)
          preparation.update({
            ...progress,
            unit: pageProgressUnit(progress.phase)
          })
        }
      })
      preparation.signal.throwIfAborted()
      if (prepared) {
        editor.commitPageSwitch(prepared)
        preparation.update({ phase: 'preparing-render', detail: page?.name ?? null })
        await preparationController.waitForPresentation(preparation.id, editor.state.sceneVersion)
        preparation.signal.throwIfAborted()
      }
      succeeded = true
    } catch (error) {
      if (preparation.signal.aborted) {
        // Another switch took over; its page is the one to show, so this one ends quietly.
        // A caller's own preparation reports its cancellation itself.
        if (ownsPreparation) return
        throw error
      }
      if (ownsPreparation) {
        const presentationTimedOut =
          error instanceof Error && error.message === 'The operation was timed out'
        preparation.fail({
          code: presentationTimedOut ? 'render-failed' : 'layout-failed',
          message: error instanceof Error ? error.message : String(error),
          retryable: true
        })
        if (presentationTimedOut) {
          toast.error(
            notificationMessages.get().operationFailed({
              error: error instanceof Error ? error.message : String(error)
            })
          )
        }
      }
      throw error
    } finally {
      if (ownsPreparation && succeeded) preparation.complete()
    }
  }

  const store = {
    ...editor,
    state,
    preparationController,
    canvasReady: canvasReadiness.promise,
    markCanvasReady: () => canvasReadiness.resolve(undefined),
    onPreparationEvent<Event extends EditorPreparationEventName>(
      event: Event,
      handler: EditorPreparationEvents[Event]
    ) {
      return preparationEvents.on(event, handler)
    },
    panes,
    selectedNodes,
    selectedNode,
    layerTree,
    splitTree: panes.splitTree,
    activePaneId: panes.activePaneId,
    visiblePaneCount: panes.visiblePaneCount,
    getPaneRenderState: panes.getPaneRenderState,
    setActivePane: panes.setActivePane,
    switchPage,
    recentPages: recentPages.ids,
    splitPane: panes.splitPane,
    closePane: panes.closePane,
    resizePane: panes.resizePane,
    setSplitSizes: panes.setSplitSizes,

    // App-specific overrides and additions
    ...modules,
    dispose() {
      stopColorSpaceSync()
      recentPages.dispose()
      stopPreparationTasks()
      disposeSelection()
      modules.dispose()
    }
  }

  defineEditorStoreAccessors(store, editor)

  return store
}

export const createEditorStore = scopedStoreFactory(buildEditorStore)

export type EditorStore = ReturnType<typeof createEditorStore>

export { getActiveEditorStore, setActiveEditorStore, useEditorStore }
