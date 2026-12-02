<script setup lang="ts">
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui'
import { computed, ref } from 'vue'

import { WEB_FONT_PROVIDER_LABELS, type WebFontProviderId } from '@lawha/core/text'
import { useI18n } from '@lawha/vue/i18n'

import { fontStatusMessage, openMissingFontsDialog } from '@/app/editor/fonts/missing'
import { useDocumentFontStatus } from '@/app/editor/fonts/status'
import FontStatusText from '@/components/font-status/FontStatusText.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import { usePopoverUI } from '@/components/ui/overlay/popover'

/**
 * What happened to the fonts of the selected text: matched to an installed font of another
 * spelling, downloaded, drawn by an open font in place of one no free source has, or missing,
 * with what to do about it. Nothing shows while every face is drawn in its own font.
 */
const { nodeIds } = defineProps<{ nodeIds: readonly string[] }>()
const emit = defineEmits<{ choose: [] }>()

const { fonts } = useI18n()
const { status, retrying, retry } = useDocumentFontStatus()
const open = ref(false)
const popover = usePopoverUI({ content: 'w-72 p-3 text-xs' })

function providerLabel(provider: string): string {
  return WEB_FONT_PROVIDER_LABELS[provider as WebFontProviderId] ?? provider
}

const faces = computed(() => {
  const selected = new Set(nodeIds)
  return status.value.faces
    .filter((face) => face.nodeIds.some((id) => selected.has(id)))
    .flatMap((face) => {
      const message = fontStatusMessage(face, providerLabel)
      return message ? [{ face, message }] : []
    })
})
const issues = computed(() => faces.value.filter(({ face }) => face.status !== 'available'))

function choose() {
  open.value = false
  emit('choose')
}

function replace() {
  open.value = false
  openMissingFontsDialog(issues.value[0]?.face.family ?? faces.value[0]?.face.family)
}
</script>

<template>
  <PopoverRoot v-if="faces.length > 0" v-model:open="open">
    <PopoverTrigger as-child>
      <IconButton
        :label="fonts.fontStatus"
        size="xs"
        data-test-id="typography-font-status"
        :data-font-issue="issues.length > 0"
      >
        <icon-lucide-alert-triangle
          v-if="issues.length > 0"
          class="size-3.5 text-warning-action"
          aria-hidden="true"
        />
        <icon-lucide-info v-else class="size-3.5 text-muted" aria-hidden="true" />
      </IconButton>
    </PopoverTrigger>
    <PopoverPortal>
      <PopoverContent :class="popover.content" align="end" :side-offset="6">
        <ul class="grid gap-2" :aria-label="fonts.fontStatus">
          <li
            v-for="{ face, message } in faces"
            :key="`${face.family}:${face.name}`"
            data-test-id="typography-font-status-face"
            class="grid gap-0.5"
          >
            <strong class="truncate">{{ face.family }} {{ face.name }}</strong>
            <FontStatusText :message="message" class="text-muted" />
          </li>
        </ul>
        <div v-if="issues.length > 0" class="mt-3 flex flex-wrap gap-1.5">
          <AppButton size="xs" variant="outline" @click="choose">
            {{ fonts.chooseAnotherFont }}
          </AppButton>
          <AppButton size="xs" variant="outline" @click="replace">
            {{ fonts.replaceInDocument }}
          </AppButton>
          <AppButton size="xs" variant="ghost" :disabled="retrying" @click="retry">
            {{ retrying ? fonts.retrying : fonts.retryDownload }}
          </AppButton>
        </div>
      </PopoverContent>
    </PopoverPortal>
  </PopoverRoot>
</template>
