<script setup lang="ts">
import { refDebounced } from '@vueuse/core'
import { tv } from 'tailwind-variants'
import { computed, onMounted, shallowRef, toRef, watch } from 'vue'

import { useHelpMessages } from '@lawha/vue/i18n'

import { useHelpAnswer } from '@/app/help/answer'
import { HELP_CATEGORIES } from '@/app/help/categories'
import type { HelpTarget } from '@/app/help/dialog'
import { loadHelpSearch } from '@/app/help/index/load'
import { helpArticleFromURL, helpArticlePath, helpArticleURL } from '@/app/help/links'
import type { HelpSearch, HelpSearchHit } from '@/app/help/search/engine'
import type { HelpArticle, HelpLocale } from '@/app/help/types'
import { openExternalLink } from '@/app/shell/ui'
import MarkdownContent from '@/components/markdown/MarkdownContent.vue'
import AppButton from '@/components/ui/button/AppButton.vue'
import IconButton from '@/components/ui/button/IconButton.vue'
import AppAlert from '@/components/ui/feedback/AppAlert.vue'
import AppInput from '@/components/ui/input/AppInput.vue'
import SegmentedControl from '@/components/ui/select/SegmentedControl.vue'
import theme from '@/theme/help/center'

const {
  locale,
  variant = 'app',
  endpoint,
  target = {}
} = defineProps<{
  /** The language of the articles: Arabic, or English for every other interface language. */
  locale: HelpLocale
  /** In the app articles open in place; on the docs site results are links to their pages. */
  variant?: 'app' | 'site'
  /** The AI answer endpoint. */
  endpoint: string
  /** The article or search to open on. */
  target?: HelpTarget
}>()

const t = useHelpMessages()
const ui = tv(theme)()

const search = shallowRef<HelpSearch | null>(null)
const mode = shallowRef<'search' | 'ask'>('search')
const query = shallowRef('')
const debouncedQuery = refDebounced(query, 80)
const article = shallowRef<HelpArticle | null>(null)
const answer = useHelpAnswer({ endpoint: toRef(() => endpoint), locale: toRef(() => locale) })

const modes = computed(() => [
  { value: 'search', label: t.value.modeSearch },
  { value: 'ask', label: t.value.modeAsk }
])

const hits = computed<HelpSearchHit[]>(() =>
  search.value && debouncedQuery.value.trim()
    ? search.value.search(debouncedQuery.value, { locale })
    : []
)

const categories = computed(() =>
  HELP_CATEGORIES.map((category) => ({
    id: category.id,
    label: category[locale],
    articles: (search.value?.articles ?? []).filter(
      (entry) => entry.locale === locale && entry.category === category.id
    )
  })).filter((category) => category.articles.length > 0)
)

const related = computed(() =>
  (article.value?.related ?? []).flatMap((slug) => {
    const found = search.value?.article(locale, slug)
    return found ? [found] : []
  })
)

/** Links between articles point at the docs site, where the app opens them in place. */
const articleMarkdown = computed(() =>
  (article.value?.markdown ?? '')
    .replace(/^# .*\n+/, '')
    .replace(/\]\(\.\/([a-z0-9-]+)(#[^)]*)?\)/g, (_match, slug: string, hash = '') => {
      return `](${helpArticleURL(locale, slug)}${hash})`
    })
)

const answerAlert = computed(() => {
  const messages = {
    unavailable: t.value.askUnavailable,
    'rate-limited': t.value.askRateLimited,
    failed: t.value.askFailed,
    offline: t.value.askOffline
  } as const
  const status = answer.status.value
  return status in messages ? messages[status as keyof typeof messages] : null
})

function openArticle(slug: string) {
  const found = search.value?.article(locale, slug)
  if (!found) return
  article.value = found
  mode.value = 'search'
}

function openTarget(next: HelpTarget) {
  article.value = null
  query.value = next.query ?? ''
  if (next.slug) openArticle(next.slug)
}

function onArticleClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return
  const link = event.target.closest('a')
  const place = link ? helpArticleFromURL(link.href) : null
  if (!place?.slug || place.locale !== locale) return
  event.preventDefault()
  openArticle(place.slug)
}

function submit() {
  if (mode.value === 'ask') {
    void answer.ask(query.value)
    return
  }
  const first = hits.value[0]
  if (!first) return
  if (variant === 'site') window.location.assign(helpArticlePath(locale, first.slug, first.anchor))
  else openArticle(first.slug)
}

watch(query, () => {
  if (mode.value === 'search' && query.value.trim()) article.value = null
})
watch(
  () => target,
  (next) => openTarget(next)
)

onMounted(async () => {
  search.value = await loadHelpSearch()
  openTarget(target)
})
</script>

<template>
  <div
    data-slot="help-center"
    :dir="locale === 'ar' ? 'rtl' : 'ltr'"
    :lang="locale"
    :class="[ui.root(), '@container/help']"
  >
    <div :class="ui.header()">
      <div :class="ui.searchRow()">
        <IconButton
          v-if="article && variant === 'app'"
          :class="ui.back()"
          :label="t.back"
          data-test-id="help-back"
          @click="article = null"
        >
          <icon-lucide-arrow-left :class="ui.backIcon()" />
        </IconButton>
        <AppInput
          v-model="query"
          class="flex-1"
          type="search"
          autofocus
          :aria-label="mode === 'ask' ? t.askPlaceholder : t.searchLabel"
          :placeholder="mode === 'ask' ? t.askPlaceholder : t.searchPlaceholder"
          @enter="submit"
        />
        <AppButton
          v-if="mode === 'ask'"
          variant="solid"
          color="primary"
          data-test-id="help-ask"
          @click="answer.status.value === 'answering' ? answer.stop() : submit()"
        >
          {{ answer.status.value === 'answering' ? t.stop : t.ask }}
        </AppButton>
      </div>
      <SegmentedControl v-model="mode" :options="modes" :label="t.title" />
    </div>

    <div :class="ui.body()">
      <section v-if="mode === 'ask'" aria-live="polite">
        <p :class="ui.disclaimer()">{{ t.askDisclaimer }}</p>
        <div :class="ui.answer()" data-test-id="help-answer">
          <p
            v-if="answer.status.value === 'answering' && !answer.text.value"
            :class="ui.answerStatus()"
          >
            {{ t.answering }}
          </p>
          <MarkdownContent
            v-if="answer.text.value"
            :content="answer.text.value"
            :mode="answer.status.value === 'answering' ? 'streaming' : 'static'"
            @click.capture="onArticleClick"
          />
          <AppAlert v-if="answerAlert" tone="warning" :heading="answerAlert" />
          <div v-if="answer.sources.value.length > 0" :class="ui.sources()">
            <p :class="ui.sectionTitle()">{{ t.sources }}</p>
            <template v-for="source in answer.sources.value" :key="source.url">
              <a
                v-if="variant === 'site'"
                :class="ui.articleLink()"
                :href="helpArticlePath(locale, source.slug)"
              >
                {{ source.title }}
              </a>
              <button
                v-else
                type="button"
                :class="ui.articleLink()"
                @click="openArticle(source.slug)"
              >
                {{ source.title }}
              </button>
            </template>
          </div>
        </div>
      </section>

      <article v-else-if="article" :class="ui.article()" data-test-id="help-article">
        <h2 class="text-base font-semibold">{{ article.title }}</h2>
        <div @click.capture="onArticleClick">
          <MarkdownContent :content="articleMarkdown" density="comfortable" />
        </div>
        <div v-if="related.length > 0">
          <p :class="ui.sectionTitle()">{{ t.related }}</p>
          <div :class="ui.related()">
            <button
              v-for="entry in related"
              :key="entry.slug"
              type="button"
              :class="ui.relatedLink()"
              @click="openArticle(entry.slug)"
            >
              {{ entry.title }}
            </button>
          </div>
        </div>
        <div :class="ui.articleActions()">
          <AppButton
            variant="outline"
            @click="void openExternalLink(helpArticleURL(locale, article.slug))"
          >
            {{ t.openOnWebsite }}
          </AppButton>
        </div>
      </article>

      <section v-else-if="query.trim()">
        <p :class="ui.sectionTitle()" data-test-id="help-result-count">
          {{ t.results(hits.length) }}
        </p>
        <p v-if="hits.length === 0" :class="ui.empty()">{{ t.noResults }}</p>
        <div :class="ui.results()" data-test-id="help-results">
          <template v-for="hit in hits" :key="hit.slug">
            <a
              v-if="variant === 'site'"
              :class="ui.result()"
              :href="helpArticlePath(locale, hit.slug, hit.anchor)"
            >
              <span :class="ui.resultTitle()">{{ hit.title }}</span>
              <span v-if="hit.heading" :class="ui.resultHeading()">{{ hit.heading }}</span>
              <span :class="ui.resultSnippet()">{{ hit.snippet }}</span>
            </a>
            <button v-else type="button" :class="ui.result()" @click="openArticle(hit.slug)">
              <span :class="ui.resultTitle()">{{ hit.title }}</span>
              <span v-if="hit.heading" :class="ui.resultHeading()">{{ hit.heading }}</span>
              <span :class="ui.resultSnippet()">{{ hit.snippet }}</span>
            </button>
          </template>
        </div>
      </section>

      <section v-else>
        <p :class="ui.sectionTitle()">{{ t.categories }}</p>
        <div :class="ui.categories()">
          <div v-for="category in categories" :key="category.id" :class="ui.category()">
            <h3 :class="ui.categoryTitle()">{{ category.label }}</h3>
            <div :class="ui.articleLinks()">
              <template v-for="entry in category.articles" :key="entry.slug">
                <a
                  v-if="variant === 'site'"
                  :class="ui.articleLink()"
                  :href="helpArticlePath(locale, entry.slug)"
                >
                  {{ entry.title }}
                </a>
                <button
                  v-else
                  type="button"
                  :class="ui.articleLink()"
                  @click="openArticle(entry.slug)"
                >
                  {{ entry.title }}
                </button>
              </template>
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
