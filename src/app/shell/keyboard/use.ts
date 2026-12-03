import { useActiveElement } from '@vueuse/core'
import { computed } from 'vue'

import { shortcutPlatform, useEditorCommands } from '@lawha/vue/editor/commands'
import { useViewportKind } from '@lawha/vue/editor/viewport-kind'

import { useAIChat } from '@/app/ai/chat/use'
import { useEditorStore } from '@/app/editor/active-store'
import { createKeyboardActions } from '@/app/shell/keyboard/actions'
import { bindEditorClipboard } from '@/app/shell/keyboard/clipboard'
import { isInputElement } from '@/app/shell/keyboard/focus'
import { bindNudgeKeys } from '@/app/shell/keyboard/nudging'
import { registerKeyboardShortcuts } from '@/app/shell/keyboard/registry'
import { blockWebViewBrowserKeys } from '@/app/shell/keyboard/webview-keys'
import { openFileDialog } from '@/app/shell/menu/use'
import {
  closeTab,
  openNewFileTab,
  createTab,
  switchAdjacentTab,
  activeTab as activeTabRef
} from '@/app/tabs'
import { isTauri } from '@/app/tauri/env'

export function useKeyboard() {
  const { activeTab } = useAIChat()
  const store = useEditorStore()
  const { isMobile } = useViewportKind()
  const { runCommand, setOpacityTarget } = useEditorCommands()
  const activeElement = useActiveElement({ triggerOnRemoval: true })
  const inputFocused = computed(() => isInputElement(activeElement.value))

  const actions = createKeyboardActions({
    store,
    activeTab,
    isMobile,
    runCommand,
    setOpacityTarget
  })

  bindEditorClipboard(store)
  bindNudgeKeys(store)
  // WebView2 reloads, navigates, prints, and finds on keys the page leaves alone.
  if (isTauri() && shortcutPlatform() === 'windows') blockWebViewBrowserKeys()

  registerKeyboardShortcuts({
    inputFocused,
    store,
    runCommand,
    actions,
    openFileDialog: () => {
      void openFileDialog()
    },
    closeActiveTab: () => {
      if (activeTabRef.value) void closeTab(activeTabRef.value.id)
    },
    createTab: () => createTab(),
    openNewFileTab: () => openNewFileTab(),
    switchAdjacentTab
  })
}
