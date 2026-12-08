<script setup lang="ts">
import { Content, useData, withBase } from 'vitepress'
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, watch } from 'vue'

import { HELP_CATEGORIES } from '@/app/help/categories'
import type { HelpLocale } from '@/app/help/types'

import { data as articles } from './help.data'

import './help.css'

/** The client-only search and AI answers; the server renders the article and its navigation. */
const HelpSiteCenter = defineAsyncComponent(() => import('./HelpSiteCenter.vue'))

const { page, frontmatter } = useData()

const locale = computed<HelpLocale>(() => (page.value.relativePath.startsWith('en/') ? 'en' : 'ar'))
const slug = computed(() => /([a-z0-9-]+)\.md$/.exec(page.value.relativePath)?.[1] ?? 'index')
const isHome = computed(() => slug.value === 'index')
const home = computed(() => withBase(locale.value === 'ar' ? '/help/' : '/en/help/'))
const otherLanguage = computed(() => {
  const base = locale.value === 'ar' ? '/en/help/' : '/help/'
  return withBase(isHome.value ? base : `${base}${slug.value}`)
})
const labels = computed(() =>
  locale.value === 'ar'
    ? {
        title: 'مركز المساعدة',
        other: 'English',
        search: 'ابحث في المساعدة أو اسأل الذكاء الاصطناعي',
        related: 'مقالات ذات صلة',
        topics: 'الموضوعات'
      }
    : {
        title: 'Help Center',
        other: 'العربية',
        search: 'Search help or ask AI',
        related: 'Related articles',
        topics: 'Topics'
      }
)

const own = computed(() => articles.filter((article) => article.locale === locale.value))
const sections = computed(() =>
  HELP_CATEGORIES.map((category) => ({
    id: category.id,
    label: category[locale.value],
    articles: own.value
      .filter((article) => article.category === category.id)
      .toSorted((a, b) => a.order - b.order)
  })).filter((section) => section.articles.length > 0)
)
const current = computed(() => own.value.find((article) => article.slug === slug.value))
const category = computed(() =>
  sections.value.find((section) => section.id === current.value?.category)
)
const related = computed(() =>
  (current.value?.related ?? []).flatMap((name) => {
    const found = own.value.find((article) => article.slug === name)
    return found ? [found] : []
  })
)
const searchAction = home

// The root locale is English; an Arabic help page says so on <html>, as the home page does.
function applyDirection() {
  document.documentElement.lang = locale.value
  document.documentElement.dir = locale.value === 'ar' ? 'rtl' : 'ltr'
}
onMounted(async () => {
  await nextTick()
  applyDirection()
})
watch(locale, applyDirection)
onBeforeUnmount(() => {
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
})
</script>

<template>
  <div class="help-layout" :dir="locale === 'ar' ? 'rtl' : 'ltr'" :lang="locale">
    <aside class="help-nav" :aria-label="labels.topics">
      <a class="help-nav-home" :href="home">{{ labels.title }}</a>
      <section v-for="section in sections" :key="section.id" class="help-nav-section">
        <h2>{{ section.label }}</h2>
        <a
          v-for="article in section.articles"
          :key="article.slug"
          :href="withBase(article.url)"
          :aria-current="article.slug === slug ? 'page' : undefined"
        >
          {{ article.title }}
        </a>
      </section>
    </aside>
    <main class="help-main">
      <div class="help-top">
        <nav class="help-breadcrumb">
          <a :href="home">{{ labels.title }}</a>
          <template v-if="category">
            <span aria-hidden="true">/</span>
            <span>{{ category.label }}</span>
          </template>
        </nav>
        <a class="help-language" :href="otherLanguage" :hreflang="locale === 'ar' ? 'en' : 'ar'">
          {{ labels.other }}
        </a>
      </div>
      <form v-if="!isHome" class="help-search" :action="searchAction" method="get" role="search">
        <input name="q" type="search" :placeholder="labels.search" :aria-label="labels.search" />
      </form>
      <Content class="vp-doc help-article" />
      <ClientOnly v-if="isHome">
        <HelpSiteCenter :locale="locale" />
      </ClientOnly>
      <section v-if="related.length > 0 && !frontmatter.helpHome" class="help-related">
        <h2>{{ labels.related }}</h2>
        <a v-for="article in related" :key="article.slug" :href="withBase(article.url)">
          {{ article.title }}
        </a>
      </section>
    </main>
  </div>
</template>
