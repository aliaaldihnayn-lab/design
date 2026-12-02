<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { WEB_FONT_PROVIDER_LABELS, type WebFontProviderId } from '@lawha/core/text'
import { useI18n } from '@lawha/vue/i18n'

import {
  fontStatusMessage,
  missingFontsDialogFamily,
  missingFontsDialogOpen,
  replacementSuggestions,
  useFontReplacement
} from '@/app/editor/fonts/missing'
import { useDocumentFontStatus } from '@/app/editor/fonts/status'
import FontPicker from '@/components/font-picker/FontPicker.vue'
import FontStatusText from '@/components/font-status/FontStatusText.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import AppDialog from '@/components/ui/dialog/AppDialog.vue'
import AppPlaceholder from '@/components/ui/feedback/AppPlaceholder.vue'
import { useHeldContent } from '@/components/ui/overlay/held'

/**
 * Every face on the page not drawn in its own font, what draws it and why, and families to
 * replace its family with across the document: suggestions first, any family from the picker.
 */
const { fonts } = useI18n()
const { status, retrying, retry, loadAllPageFonts, pageName } = useDocumentFontStatus(
  'document',
  missingFontsDialogOpen
)
const { replacing, replace } = useFontReplacement()

function providerLabel(provider: string): string {
  return WEB_FONT_PROVIDER_LABELS[provider as WebFontProviderId] ?? provider
}

/** One row per family, with its faces, what happened to each, and suggestions for it. */
const families = computed(() => {
  const rows = new Map<
    string,
    {
      family: string
      faces: { name: string; message: ReturnType<typeof fontStatusMessage> }[]
      layers: Set<string>
      pages: Set<string>
      suggestions: string[]
    }
  >()
  for (const face of status.value.issues) {
    const row = rows.get(face.family) ?? {
      family: face.family,
      faces: [],
      layers: new Set<string>(),
      pages: new Set<string>(),
      suggestions: replacementSuggestions(face)
    }
    row.faces.push({ name: face.name, message: fontStatusMessage(face, providerLabel) })
    for (const id of face.nodeIds) {
      row.layers.add(id)
      const page = pageName(id)
      if (page) row.pages.add(page)
    }
    rows.set(face.family, row)
  }
  return [...rows.values()]
})

const shown = useHeldContent(families, missingFontsDialogOpen)

/** The family picked for each row, by the family it replaces. */
const picked = ref<Record<string, string>>({})

// Pages not opened yet have not loaded their fonts; they load as the dialog opens, so each row
// says what this machine can draw rather than what is still unloaded.
watch(
  missingFontsDialogOpen,
  (open) => {
    if (!open) return
    picked.value = {}
    void loadAllPageFonts()
  },
  { immediate: true }
)

function choice(family: string, suggestions: string[]): string {
  return picked.value[family] ?? suggestions[0] ?? ''
}

async function apply(family: string, suggestions: string[]) {
  await replace(family, choice(family, suggestions))
}
</script>

<template>
  <AppDialog
    v-model:open="missingFontsDialogOpen"
    :heading="fonts.missingFontsTitle"
    :description="fonts.missingFontsDescription"
    size="lg"
    data-test-id="missing-fonts-dialog"
  >
    <AppPlaceholder
      v-if="shown.length === 0"
      size="compact"
      :fill="false"
      :label="fonts.missingFontsEmpty"
    />
    <ul v-else class="grid gap-3">
      <li
        v-for="row in shown"
        :key="row.family"
        data-test-id="missing-font"
        :data-focused="row.family === missingFontsDialogFamily"
        class="grid gap-2 rounded border border-border p-3 text-xs data-[focused=true]:border-accent"
      >
        <div class="flex min-w-0 items-baseline gap-2">
          <strong class="min-w-0 flex-1 truncate">{{ row.family }}</strong>
          <span class="shrink-0 text-muted">
            {{
              row.layers.size === 1
                ? fonts.affectedLayer
                : fonts.affectedLayerCount({ count: row.layers.size })
            }}
          </span>
        </div>
        <p data-test-id="missing-font-pages" class="text-muted">
          {{ fonts.onPages({ pages: [...row.pages].join(', ') }) }}
        </p>
        <ul class="grid gap-0.5 text-muted">
          <li v-for="face in row.faces" :key="face.name">
            {{ face.name }}:
            <FontStatusText v-if="face.message" :message="face.message" />
          </li>
        </ul>
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-muted">{{ fonts.suggestedFonts }}</span>
          <AppButton
            v-for="suggestion in row.suggestions"
            :key="suggestion"
            size="xs"
            :variant="choice(row.family, row.suggestions) === suggestion ? 'soft' : 'ghost'"
            data-test-id="missing-font-suggestion"
            @click="picked[row.family] = suggestion"
          >
            {{ suggestion }}
          </AppButton>
        </div>
        <div class="flex items-center gap-1.5">
          <FontPicker
            class="min-w-0 flex-1"
            :model-value="choice(row.family, row.suggestions)"
            :label="fonts.replaceWith({ family: row.family })"
            @select="picked[row.family] = $event"
          />
          <AppButton
            size="xs"
            data-test-id="missing-font-replace"
            :disabled="replacing !== null || !choice(row.family, row.suggestions)"
            @click="apply(row.family, row.suggestions)"
          >
            {{ fonts.replace }}
          </AppButton>
        </div>
      </li>
    </ul>
    <template #footer>
      <AppButton variant="ghost" size="sm" :disabled="retrying" @click="retry">
        {{ retrying ? fonts.retrying : fonts.retryDownload }}
      </AppButton>
    </template>
  </AppDialog>
</template>
