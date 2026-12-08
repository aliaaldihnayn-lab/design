<script setup lang="ts">
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuPortal,
  ContextMenuRoot,
  ContextMenuTrigger
} from 'reka-ui'

import { useI18n } from '@lawha/vue/i18n'

import { resetPanelOrder, usePanelOrder } from '@/app/editor/panel-order/use'
import { useMenuUI } from '@/components/ui/menu/menu'
import MenuScrollArea from '@/components/ui/menu/MenuScrollArea.vue'

/** Right-clicking a panel's tab row offers to put every panel back in its default order. */
const { panels } = useI18n()
const { customized } = usePanelOrder()
const menu = useMenuUI({ content: 'w-48', item: 'justify-start gap-2' })
</script>

<template>
  <ContextMenuRoot>
    <ContextMenuTrigger as-child>
      <slot />
    </ContextMenuTrigger>
    <ContextMenuPortal>
      <ContextMenuContent :class="menu.content">
        <MenuScrollArea>
          <ContextMenuItem
            :disabled="!customized"
            :class="menu.item"
            @select="resetPanelOrder"
          >
            <icon-lucide-rotate-ccw :class="menu.icon" />
            {{ panels.resetPanelOrder }}
          </ContextMenuItem>
        </MenuScrollArea>
      </ContextMenuContent>
    </ContextMenuPortal>
  </ContextMenuRoot>
</template>
