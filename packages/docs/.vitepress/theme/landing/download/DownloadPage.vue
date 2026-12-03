<script setup lang="ts">
import IconGithub from '~icons/lucide/github'
import IconShieldCheck from '~icons/lucide/shield-check'

import { provideLandingMessages, type LandingMessages } from '../content/messages'
import ActionButton from '../ui/ActionButton.vue'
import BetaSection from './BetaSection.vue'
import DownloadHero from './DownloadHero.vue'
import OtherWays from './OtherWays.vue'
import PlatformFiles from './PlatformFiles.vue'
import { data as releases } from './releases.data'
import { useVisitorSystem } from './visitor'

import '../landing.css'

/** The copy of the page's locale, imported by that locale's `download.md`. */
const { messages } = defineProps<{ messages: LandingMessages }>()
provideLandingMessages(messages)
const system = useVisitorSystem()
// Until there is a stable release, the newest pre-release (the preview) is the one offered.
const main = releases.stable ?? releases.beta
const beta = releases.stable ? releases.beta : null
</script>

<template>
  <div class="landing download-page">
    <DownloadHero :release="main" :system="system" />
    <section v-if="main" id="all" class="landing-section">
      <header class="section-header">
        <h2>{{ messages.download.allTitle }}</h2>
        <div class="header-actions">
          <ActionButton v-if="main.checksums" :href="main.checksums" :icon="IconShieldCheck" small>
            {{ messages.download.checksums }}
          </ActionButton>
          <ActionButton :href="main.url" :icon="IconGithub" small>
            {{ messages.download.onGitHub }}
          </ActionButton>
        </div>
      </header>
      <PlatformFiles :release="main" :current="system?.platform" />
    </section>
    <BetaSection v-if="beta" :release="beta" :current="system?.platform" />
    <OtherWays />
  </div>
</template>

<style scoped>
.section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px 24px;
}

.header-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
</style>
