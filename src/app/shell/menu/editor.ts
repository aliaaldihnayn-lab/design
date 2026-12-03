import { useEditorCommands, type EditorCommandId } from '@lawha/vue/editor/commands'

import { useEditorStore } from '@/app/editor/active-store'
import { isArrangeCommand, runArrange } from '@/app/editor/selection/arrange'
import { clearRecentFiles, forgetRecentFile, recentLocalFileAt } from '@/app/recent-files'
import { onCanvasSelection, runFocusedCommand } from '@/app/shell/commands/focused'
import type { MenuCommandOrigin } from '@/app/shell/keyboard/menu-keys'
import { createSharedEditorMenuActions } from '@/app/shell/menu/actions/editor'
import { createSelectionMenuActions } from '@/app/shell/menu/actions/selection'
import { watchNativeMenuFeatures } from '@/app/shell/menu/features'
import { openFileDialog, openFileFromPath } from '@/app/shell/menu/files'
import { useNativeMenuEvents } from '@/app/shell/menu/native-events'
import { watchNativeMenuLabels } from '@/app/shell/menu/native-labels'
import { usePluginMenu } from '@/app/shell/menu/plugins'
import { OPEN_RECENT_EVENT_PREFIX, watchRecentFilesMenu } from '@/app/shell/menu/recent-files'
import { createSaveMenuActions } from '@/app/shell/menu/save-actions'
import { APP_MENU_SCHEMA, type AppMenuEntry } from '@/app/shell/menu/schema'
import { SHELL_MENU_IDS } from '@/app/shell/menu/shell'
import { useAppTheme } from '@/app/shell/theme'
import { createTab, closeTab, activeTab, openNewFileTab, switchAdjacentTab } from '@/app/tabs'
import { isTauri } from '@/app/tauri/env'

function commandMenuIds(entries: readonly AppMenuEntry[]): EditorCommandId[] {
  return entries.flatMap((entry) => {
    if (entry.type === 'separator') return []
    return [...(entry.command ? [entry.command] : []), ...commandMenuIds(entry.sub ?? [])]
  })
}

const store = useEditorStore()
const COMMAND_MENU_IDS = new Set<EditorCommandId>(
  APP_MENU_SCHEMA.flatMap((group) => commandMenuIds(group.items))
)

export function useEditorMenu() {
  if (!isTauri()) return

  watchRecentFilesMenu()
  watchNativeMenuFeatures()
  watchNativeMenuLabels()

  const { setTheme } = useAppTheme()
  const { runCommand } = useEditorCommands()
  const plugins = usePluginMenu(store)
  plugins.watchNativeMenu()

  const actions: Partial<Record<string, (origin: MenuCommandOrigin) => void>> = {
    new: () => createTab(),
    'new-tab': () => openNewFileTab(),
    open: () => void openFileDialog(),
    close: () => {
      if (activeTab.value) void closeTab(activeTab.value.id)
    },
    'previous-tab': () => switchAdjacentTab(-1),
    'next-tab': () => switchAdjacentTab(1),
    'plugins-import': plugins.importPlugin,
    ...createSaveMenuActions(store),
    'export-selection': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'png')
    },
    'export-png': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'png')
    },
    'export-jpg': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'jpg')
    },
    'export-webp': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'webp')
    },
    'export-svg': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'svg')
    },
    'export-pptx': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'pptx')
    },
    'export-pdf-print': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'pdf-print')
    },
    'export-drawio': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'drawio')
    },
    'export-fig': () => {
      if (store.state.selectedIds.size > 0) void store.exportSelection(1, 'fig')
    },
    autosave: () => {
      store.state.autosaveEnabled = !store.state.autosaveEnabled
    },
    ...createSelectionMenuActions(store),
    ...createSharedEditorMenuActions(setTheme)
  }

  useNativeMenuEvents((id, origin) => {
    if (id === 'clear-recent-files') {
      void clearRecentFiles()
      return
    }
    if (id.startsWith(OPEN_RECENT_EVENT_PREFIX)) {
      const index = Number(id.slice(OPEN_RECENT_EVENT_PREFIX.length))
      const path = Number.isInteger(index) ? recentLocalFileAt(index) : null
      if (path) {
        void openFileFromPath(path).catch((error) => {
          forgetRecentFile(path)
          console.warn('[Recent files] Failed to open file', error)
        })
      }
      return
    }
    if (SHELL_MENU_IDS.has(id)) return
    const pluginAction = plugins.nativeAction(id)
    if (pluginAction) {
      pluginAction()
      return
    }
    // Arrange answers an instance's own layers with the reason, as its keys do.
    if (isArrangeCommand(id)) {
      onCanvasSelection(() => runArrange(store, id))(origin)
      return
    }
    if (COMMAND_MENU_IDS.has(id as EditorCommandId)) {
      runFocusedCommand(store, runCommand, id as EditorCommandId, origin)
      return
    }
    actions[id]?.(origin)
  })
}
