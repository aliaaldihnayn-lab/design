<script setup lang="ts">
import { useData } from 'vitepress'
import { nextTick, onMounted, shallowRef } from 'vue'

import { setLocale } from '@lawha/vue/i18n'

import { helpAskEndpoint } from '@/app/help/ask/client'
import type { HelpTarget } from '@/app/help/dialog'
import type { HelpLocale } from '@/app/help/types'
import { useAppTheme } from '@/app/shell/theme'
import HelpCenter from '@/components/help/HelpCenter.vue'

/** The app's Help Center on the docs site: client-only, its results link to the article pages. */
const { locale } = defineProps<{ locale: HelpLocale }>()

const { isDark } = useData()
const { setTheme } = useAppTheme()
const target = shallowRef<HelpTarget>({})
const ready = shallowRef(false)

onMounted(async () => {
  setTheme(isDark.value ? 'dark' : 'light')
  setLocale(locale)
  target.value = { query: new URL(window.location.href).searchParams.get('q') ?? '' }
  await nextTick()
  ready.value = true
})
</script>

<template>
  <div class="help-site-center op-app">
    <HelpCenter
      v-if="ready"
      :locale="locale"
      variant="site"
      :endpoint="helpAskEndpoint(null)"
      :target="target"
    />
  </div>
</template>
