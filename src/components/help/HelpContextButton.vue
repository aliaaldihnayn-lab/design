<script setup lang="ts">
import { useHelpMessages } from '@lawha/vue/i18n'

import { openHelp } from '@/app/help/dialog'
import IconButton from '@/components/ui/button/IconButton.vue'
import type { ControlSize } from '@/theme/control'

/** A "?" beside a complex control that opens the Help Center on the article about it. */
const {
  slug,
  anchor,
  size = 'xs'
} = defineProps<{
  slug: string
  anchor?: string
  size?: ControlSize
}>()

const t = useHelpMessages()
</script>

<template>
  <IconButton
    :label="t.contextHelp"
    :size="size"
    :data-help-slug="slug"
    @click="openHelp({ slug, anchor })"
  >
    <icon-lucide-circle-help class="size-3" />
  </IconButton>
</template>
