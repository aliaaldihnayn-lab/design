<script setup lang="ts">
import { computed } from 'vue'

import { useI18n } from '@lawha/vue/i18n'

import type { FontStatusMessage } from '@/app/editor/fonts/missing'

/** One face's font status, in words: what draws it and why. */
const { message } = defineProps<{ message: FontStatusMessage }>()
const { fonts } = useI18n()

const text = computed(() => {
  const t = fonts.value
  switch (message.kind) {
    case 'matched':
      return t.statusMatchedInstalled({ installed: message.installed })
    case 'nearest-weight':
      return t.statusNearestWeight({ installed: message.installed })
    case 'downloaded':
      return t.statusDownloaded({ family: message.family, provider: message.provider })
    case 'downloaded-from':
      return t.statusDownloadedFrom({ provider: message.provider })
    case 'cached':
      return t.statusFromCache
    case 'not-free':
      return t.statusNotFree({ family: message.family, substitute: message.substitute })
    case 'substituted':
      return t.statusSubstituted({ family: message.family, substitute: message.substitute })
    case 'unresolved':
      return t.statusUnresolved({ family: message.family })
  }
  return ''
})
</script>

<template>
  <span>{{ text }}</span>
</template>
