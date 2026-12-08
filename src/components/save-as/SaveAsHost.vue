<script setup lang="ts">
import { computed } from 'vue'

import {
  answerInPlaceSave,
  chooseSaveAsFormat,
  closeSaveAs,
  confirmSaveAs,
  inPlaceSession,
  offersFigCopy,
  saveAsSession
} from '@/app/document/save-as/session'

import SaveAsDialog from './SaveAsDialog.vue'
import SaveInPlaceDialog from './SaveInPlaceDialog.vue'

/** Save As and the warning before a save in place loses content, for whichever tab asked. */
const session = computed(() => saveAsSession.value)
const inPlace = computed(() => inPlaceSession.value)
</script>

<template>
  <SaveAsDialog
    v-if="session"
    v-model:name="session.name"
    v-model:keep-fig="session.keepFig"
    :format="session.chosen"
    :open="session.open"
    :formats="session.formats"
    :reason="session.reason"
    :saving="session.state === 'saving'"
    :error="session.error"
    :offers-fig-copy="offersFigCopy(session)"
    @update:format="chooseSaveAsFormat"
    @update:open="(open) => !open && closeSaveAs()"
    @save="confirmSaveAs"
    @cancel="closeSaveAs"
  />
  <SaveInPlaceDialog
    v-if="inPlace"
    v-model:keep-copy="inPlace.keepCopy"
    v-model:dont-ask="inPlace.dontAsk"
    :open="inPlace.open"
    :format="inPlace.format"
    :file-name="inPlace.fileName"
    @update:open="(open) => !open && answerInPlaceSave(false)"
    @save="answerInPlaceSave(true)"
    @cancel="answerInPlaceSave(false)"
  />
</template>
