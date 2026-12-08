<script setup lang="ts">
import { computed } from 'vue'

import { useHelpMessages, useI18n } from '@lawha/vue/i18n'

import { helpAskEndpoint } from '@/app/help/ask/client'
import { helpDialogOpen, helpDialogTarget } from '@/app/help/dialog'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import { IS_BROWSER, IS_TAURI } from '@/constants'

import HelpCenter from './HelpCenter.vue'

const t = useHelpMessages()
const { locale } = useI18n()
/** The articles are in Arabic and English; every other interface language reads the English. */
const helpLocale = computed(() => (locale.value === 'ar' ? 'ar' : 'en'))
const endpoint = helpAskEndpoint(IS_BROWSER && !IS_TAURI ? window.location.origin : null)
</script>

<template>
  <AppDialog
    v-model:open="helpDialogOpen"
    :heading="t.title"
    :description="t.description"
    :close-label="t.close"
    size="lg"
    height="full"
    data-test-id="help-dialog"
    :ui="{ body: 'p-0 min-h-0 flex-1' }"
  >
    <HelpCenter :locale="helpLocale" :endpoint="endpoint" :target="helpDialogTarget" />
  </AppDialog>
</template>
