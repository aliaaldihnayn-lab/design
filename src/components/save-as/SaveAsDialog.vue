<script setup lang="ts">
import { RadioGroupItem, RadioGroupRoot } from 'reka-ui'
import { tv } from 'tailwind-variants'
import { computed } from 'vue'

import { useCommonMessages, useFileMessages } from '@lawha/vue/i18n'

import type { SaveAsReason } from '@/app/document/io/save/actions'
import type { SaveFormat } from '@/app/document/save-as/formats'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialogBody from '@/components/ui/dialog/AppDialogBody.vue'
import AppDialogFooter from '@/components/ui/dialog/AppDialogFooter.vue'
import AppDialogHeader from '@/components/ui/dialog/AppDialogHeader.vue'
import AppDialogRoot from '@/components/ui/dialog/AppDialogRoot.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import AppCheckbox from '@/components/ui/toggle/AppCheckbox.vue'
import saveAsTheme from '@/theme/save-as'

import { useSaveLossLabels } from './losses'

/**
 * Save As: a name and a format from every one Lawha writes. Formats that open again as the
 * document keep it saving there; the others save a copy, each saying what it cannot keep.
 */
const {
  formats,
  reason,
  saving = false,
  error = '',
  offersFigCopy = false
} = defineProps<{
  formats: SaveFormat[]
  reason: SaveAsReason
  saving?: boolean
  error?: string
  /** Offers to save a `.fig` too, for a copy that loses content of a document with no file. */
  offersFigCopy?: boolean
}>()

const open = defineModel<boolean>('open', { default: false })
const name = defineModel<string>('name', { default: '' })
const format = defineModel<string>('format', { default: 'fig' })
const keepFig = defineModel<boolean>('keepFig', { default: true })
const emit = defineEmits<{ save: []; cancel: [] }>()

const ui = tv(saveAsTheme)()
const t = useFileMessages()
const common = useCommonMessages()
const lossLabels = useSaveLossLabels()

const groups = computed(() => [
  {
    id: 'editable',
    label: t.value.saveAsEditableGroup,
    formats: formats.filter((f) => f.editable)
  },
  { id: 'copy', label: t.value.saveAsCopyGroup, formats: formats.filter((f) => !f.editable) }
])
const chosen = computed(() => formats.find((entry) => entry.id === format.value))
const reasonMessage = computed(() => {
  if (reason === 'unwritable') return t.value.saveAsUnwritable
  if (reason === 'permission') return t.value.saveAsPermission
  return ''
})
</script>

<template>
  <AppDialogRoot v-model:open="open" size="md">
    <AppDialogHeader
      :heading="t.saveAsHeading"
      :description="t.saveAsDescription"
      :close-label="common.close"
    />

    <AppDialogBody>
      <fieldset :class="ui.stack()" :disabled="saving">
        <AppAlert v-if="reasonMessage" tone="warning" :description="reasonMessage" />

        <div :class="ui.field()">
          <label for="save-as-name" :class="ui.label()">{{ t.saveAsName }}</label>
          <AppInput id="save-as-name" v-model="name" dir="auto" />
        </div>

        <div :class="ui.field()">
          <span id="save-as-format" :class="ui.label()">{{ t.saveAsFormat }}</span>
          <RadioGroupRoot
            v-model="format"
            aria-labelledby="save-as-format"
            :class="ui.choices()"
            data-slot="save-as-formats"
          >
            <template v-for="group in groups" :key="group.id">
              <span :class="ui.group({ class: 'col-span-2' })">{{ group.label }}</span>
              <RadioGroupItem
                v-for="entry in group.formats"
                :key="entry.id"
                :value="entry.id"
                :data-format="entry.id"
                :class="ui.choice()"
              >
                <span :class="ui.choiceMark()" aria-hidden="true" />
                <span :class="ui.choiceLabel()">{{ entry.label }}</span>
                <span :class="ui.choiceExtension()" dir="ltr">.{{ entry.extension }}</span>
              </RadioGroupItem>
            </template>
          </RadioGroupRoot>
        </div>

        <div v-if="chosen" :class="ui.field()" data-slot="save-as-format-note">
          <p :class="ui.note()">
            {{ chosen.editable ? t.saveAsEditableNote : t.saveAsCopyNote }}
          </p>
          <template v-if="chosen.losses.length > 0">
            <span :class="ui.label()">{{ t.saveAsLossesHeading }}</span>
            <ul :class="ui.losses()">
              <li v-for="loss in chosen.losses" :key="loss" :class="ui.loss()" :data-loss="loss">
                {{ lossLabels[loss] }}
              </li>
            </ul>
          </template>
        </div>

        <label v-if="offersFigCopy" :class="ui.option()">
          <AppCheckbox v-model="keepFig" aria-labelledby="save-as-keep-fig" />
          <span id="save-as-keep-fig">{{ t.saveAsKeepFig }}</span>
        </label>

        <AppAlert v-if="error" tone="error" :heading="t.saveAsFailed" :description="error" />
      </fieldset>
    </AppDialogBody>

    <AppDialogFooter :ui="{ footer: 'justify-between' }">
      <AppButton @click="emit('cancel')">{{ common.cancel }}</AppButton>
      <AppButton
        color="primary"
        variant="solid"
        :loading="saving"
        :disabled="!name.trim() || !chosen"
        @click="emit('save')"
      >
        {{ t.saveAsAction }}
      </AppButton>
    </AppDialogFooter>
  </AppDialogRoot>
</template>
