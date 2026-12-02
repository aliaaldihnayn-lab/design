import { computed, ref, watch, type Ref } from 'vue'

import { computeAllLayouts } from '@lawha/core/layout'
import { DocumentFontUses, fontManager, fontResolver } from '@lawha/core/text'
import { useEditorEvent } from '@lawha/vue/editor/events'

import { useEditorStore } from '@/app/editor/active-store'
import { ensureGraphFonts, loadFont, requestLocalFontAccess } from '@/app/editor/fonts'

/** Whose fonts a status reads: the page in view, or every page of the document. */
export type FontStatusScope = 'page' | 'document'

/**
 * The fonts of the page in view, or of every page; `enabled` keeps a document's status from
 * walking every page while nothing shows it, such as a closed dialog.
 */
export function useDocumentFontStatus(
  scope: FontStatusScope = 'page',
  enabled: Ref<boolean> = ref(true)
) {
  const editor = useEditorStore()
  const revision = ref(0)
  const retrying = ref(false)

  const roots = (): string[] => {
    if (!enabled.value) return []
    if (scope === 'page') return [editor.state.currentPageId]
    return editor.graph.getPages().map((page) => page.id)
  }

  // The text faces, kept by layer: a keystroke updates one layer rather than walking a page of
  // tens of thousands of layers again.
  let uses = new DocumentFontUses(editor.graph, roots())

  const refresh = () => {
    revision.value++
  }
  const rebuild = () => {
    uses = new DocumentFontUses(editor.graph, roots())
    refresh()
  }
  const updateNode = (nodeId: string) => {
    // A page added or removed changes which roots a document's status reads.
    if (scope === 'document' && editor.graph.getNode(nodeId)?.parentId === editor.graph.rootId) {
      rebuild()
      return
    }
    uses.update(nodeId)
    refresh()
  }

  useEditorEvent('font:resolution-changed', refresh)
  // Fonts a paste or script loads reach no resolver, so their arrival refreshes the status too.
  useEditorEvent('font:loaded', refresh)
  useEditorEvent('graph:replaced', rebuild)
  useEditorEvent('page:changed', () => {
    if (scope === 'page') rebuild()
  })
  watch(enabled, rebuild)
  useEditorEvent('node:created', (node) =>
    scope === 'document' && node.parentId === editor.graph.rootId ? rebuild() : updateNode(node.id)
  )
  useEditorEvent('node:updated', updateNode)
  useEditorEvent('node:reparented', updateNode)
  useEditorEvent('node:reordered', updateNode)
  useEditorEvent('node:deleted', (nodeId) => {
    uses.remove(nodeId)
    refresh()
  })

  /**
   * Loads the fonts of every page's text, as the page in view loads its own, so a document's
   * status reports pages not opened yet by what this machine can draw, not by what is unloaded.
   */
  async function loadAllPageFonts(): Promise<void> {
    const ids = [...editor.graph.getAllNodes()]
      .filter((node) => node.type === 'TEXT')
      .map((node) => node.id)
    if (ids.length === 0) return
    await ensureGraphFonts(editor.graph, ids, editor.renderer)
    refresh()
  }

  /** The name of the page a layer is on. */
  function pageName(nodeId: string): string | null {
    const pageId = editor.graph.pageOf(nodeId)
    return pageId ? (editor.graph.getNode(pageId)?.name ?? null) : null
  }

  const status = computed(() => {
    void revision.value
    return uses.status()
  })

  async function retry() {
    if (retrying.value) return
    retrying.value = true
    const preparation = editor.preparationController.begin({ kind: 'font-retry' })
    let succeeded = false
    try {
      if (fontManager.localAccessState() === 'prompt') {
        await requestLocalFontAccess().catch(() => [])
      }
      const issues = status.value.issues
      await Promise.all(
        issues.map(async ({ family, style }) => {
          fontManager.resetWebFontFailures(family, style)
          fontResolver.reset(
            `face:${family.trim().toLocaleLowerCase()}:${style.toLocaleLowerCase()}`
          )
          await loadFont(family, style, '', preparation.signal)
        })
      )
      editor.renderer?.invalidateAllPictures()
      editor.graph.applyDerivedLayoutDuring(() =>
        computeAllLayouts(editor.graph, editor.state.currentPageId)
      )
      preparation.update({ phase: 'preparing-render' })
      editor.requestRender()
      if (editor.renderer) {
        await editor.preparationController.waitForPresentation(
          preparation.id,
          editor.state.sceneVersion
        )
      }
      refresh()
      succeeded = true
    } catch (error) {
      if (!preparation.signal.aborted) {
        preparation.fail({
          code: 'font-failed',
          message: error instanceof Error ? error.message : String(error),
          retryable: true
        })
      }
    } finally {
      if (succeeded) preparation.complete()
      retrying.value = false
    }
  }

  function selectAffectedNodes() {
    editor.select(status.value.issues.flatMap((issue) => issue.nodeIds))
  }

  return { status, retrying, retry, selectAffectedNodes, loadAllPageFonts, pageName }
}
