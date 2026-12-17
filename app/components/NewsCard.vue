<script setup lang="ts">
import type { NewsItem, NewsKind } from '#shared/types/weather'
import { formatRelativeTime } from '#shared/utils/time'

/**
 * One product on the news page: who wrote it, when, and the lines it leads with, in the
 * forecasters' words. The full text is on its own page; the agency's copy is linked beside it.
 */
const props = defineProps<{
  item: NewsItem
  now: number
  /**
   * Zone for the issue time: the chosen place's. Null without a place, when only "3 h ago" is
   * shown (the server cannot know the visitor's zone, and the page must render the same on both).
   */
  timezone: string | null
  /** The lead story: its points set larger. */
  lead?: boolean
}>()

const format = useWeatherFormat()

const ICONS: Record<NewsKind, string> = {
  'area-discussion': 'i-lucide-message-square-text',
  'hazardous-outlook': 'i-lucide-triangle-alert',
  'short-range': 'i-lucide-map',
  'extended-range': 'i-lucide-calendar-days',
  'convective-outlook': 'i-lucide-cloud-lightning',
  'mesoscale-discussion': 'i-lucide-scan-search',
  'long-range': 'i-lucide-calendar-range',
  'tropical-outlook': 'i-lucide-tornado',
  'tropical-storm': 'i-lucide-tornado',
  'space-weather': 'i-lucide-sun'
}

/** Kinds whose tag is a warning sign rather than a description. */
const URGENT_TAG = /risk|warning|watch|alert|hurricane|tropical storm/i

const issued = computed(() => {
  const ago = `Issued ${formatRelativeTime(props.item.issued, props.now)}`
  return props.timezone ? `${ago} · ${format.dateTime(props.item.issued, props.timezone)}` : ago
})
const urgent = computed(() => props.item.tag !== null && URGENT_TAG.test(props.item.tag) && !/^No /i.test(props.item.tag))
const readLabel = computed(() => props.item.kind.endsWith('outlook') ? 'Read the outlook' : 'Read the discussion')
</script>

<template>
  <article
    class="flex h-full flex-col gap-2 border border-line bg-raised p-4"
    :class="lead ? 'border-line-accent' : ''"
  >
    <header class="flex flex-col gap-1">
      <p class="tui-label flex items-center gap-2">
        <UIcon
          :name="ICONS[item.kind]"
          class="size-4 shrink-0 text-accent"
        />
        <span class="min-w-0 flex-1 truncate">{{ item.agency }}</span>
      </p>
      <h3
        class="num-display leading-tight"
        :class="lead ? 'text-stat' : 'text-title'"
      >
        {{ item.title }}
      </h3>
      <p class="text-meta text-faint">
        <time :datetime="item.issued">{{ issued }}</time>
      </p>
    </header>

    <p
      v-if="item.tag || item.headline"
      class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-small"
    >
      <span
        v-if="item.tag"
        class="border px-1.5 text-label font-medium tracking-[0.1em] uppercase"
        :class="urgent ? 'border-warn text-warn' : 'border-line text-dim'"
      >{{ item.tag }}</span>
      <span
        v-if="item.headline"
        class="text-body"
      >{{ item.headline }}</span>
    </p>

    <ul
      v-if="item.points.length"
      class="flex flex-col gap-1.5"
      :class="lead ? 'text-body' : 'text-small text-body'"
    >
      <li
        v-for="point in item.points"
        :key="point"
        class="flex gap-2"
      >
        <span
          aria-hidden="true"
          class="text-accent"
        >›</span>
        <span>{{ point }}</span>
      </li>
    </ul>

    <p
      v-if="item.summary"
      class="text-small text-dim"
      :class="lead ? '' : 'line-clamp-5'"
    >
      {{ item.summary }}
    </p>

    <footer class="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-meta">
      <NuxtLink
        v-if="item.productId"
        :to="`/news/product/${item.productId}`"
        class="text-accent underline-offset-2 hover:underline"
      >
        {{ readLabel }} →
      </NuxtLink>
      <a
        :href="item.url"
        target="_blank"
        rel="noopener"
        class="text-muted underline-offset-2 transition-colors hover:text-accent hover:underline"
      >On the agency's site ↗</a>
    </footer>
  </article>
</template>
