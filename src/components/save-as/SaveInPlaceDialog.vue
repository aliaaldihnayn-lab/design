<script setup lang="ts">
import { tv } from 'tailwind-variants'

import { useCommonMessages, useFileMessages } from '@lawha/vue/i18n'

import type { SaveFormat } from '@/app/document/save-as/formats'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialogBody from '@/components/ui/dialog/AppDialogBody.vue'
import AppDialogFooter from '@/components/ui/dialog/AppDialogFooter.vue'
import AppDialogHeader from '@/components/ui/dialog/AppDialogHeader.vue'
import AppDialogRoot from '@/components/ui/dialog/AppDialogRoot.vue'
import AppCheckbox from '@/components/ui/toggle/AppCheckbox.vue'
import saveAsTheme from '@/theme/save-as'

import { useSaveLossLabels } from './losses'

/**
 * Asked once per document before Save writes back to a file whose format cannot hold everything,
 * such as a Photoshop file opened in Lawha: what the file will lose, and whether to keep a `.fig`.
 */
const { format, fileName } = defineProps<{ format: SaveFormat; fileName: string }>()

const open = defineModel<boolean>('open', { default: false })
const keepCopy = defineModel<boolean>('keepCopy', { default: false })
const dontAsk = defineModel<boolean>('dontAsk', { default: false })
const emit = defineEmits<{ save: []; cancel: [] }>()

const ui = tv(saveAsTheme)()
const t = useFileMessages()
const common = useCommonMessages()
const lossLabels = useSaveLossLabels()
</script>

<template>
  <AppDialogRoot v-model:open="open" size="sm">
    <AppDialogHeader
      :heading="t.saveInPlaceHeading({ name: fileName })"
      :description="t.saveInPlaceDescription({ format: format.label })"
      :close-label="common.close"
    />

    <AppDialogBody>
      <div :class="ui.stack()">
        <ul :class="ui.losses()">
          <li v-for="loss in format.losses" :key="loss" :class="ui.loss()" :data-loss="loss">
            {{ lossLabels[loss] }}
          </li>
        </ul>
        <label :class="ui.option()">
          <AppCheckbox v-model="keepCopy" aria-labelledby="save-in-place-keep-fig" />
          <span id="save-in-place-keep-fig">{{ t.saveInPlaceKeepFig }}</span>
        </label>
        <label :class="ui.option()">
          <AppCheckbox v-model="dontAsk" aria-labelledby="save-in-place-dont-ask" />
          <span id="save-in-place-dont-ask">
            {{ t.saveInPlaceDontAsk({ format: format.label }) }}
          </span>
        </label>
      </div>
    </AppDialogBody>

    <AppDialogFooter :ui="{ footer: 'justify-between' }">
      <AppButton @click="emit('cancel')">{{ common.cancel }}</AppButton>
      <AppButton color="primary" variant="solid" @click="emit('save')">
        {{ t.saveInPlaceAction }}
      </AppButton>
    </AppDialogFooter>
  </AppDialogRoot>
</template>
