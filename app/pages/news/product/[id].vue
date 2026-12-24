<script setup lang="ts">
import type { NewsProduct } from '#shared/types/weather'
import { formatRelativeTime } from '#shared/utils/time'

/**
 * The full text of a forecast discussion or outlook, as the office wrote it: monospaced and
 * hard-wrapped, the way forecasters read it too. Only the transmission header is taken off.
 */

const route = useRoute()
const now = useSuiteNow()
const { activeToken, sectionPath } = useLocationNav()

const id = computed(() => String(route.params.id ?? ''))

const { data: product, error } = await useFetch<NewsProduct>(() => `/api/news/products/${encodeURIComponent(id.value)}`)

if (error.value) {
  const statusCode = error.value.statusCode === 400 || error.value.statusCode === 404 ? 404 : error.value.statusCode ?? 502
  throw createError({
    statusCode,
    statusMessage: statusCode === 404 ? 'No such forecast discussion' : 'The discussion could not be loaded',
    fatal: true
  })
}

/** The title line the office wrote (e.g. "Area Forecast Discussion"), and the signature under it. */
const heading = computed(() => {
  const lines = (product.value?.text ?? '').split('\n').map(line => line.trim()).filter(Boolean)
  const signatureIndex = lines.findIndex(line => /^(National Weather Service|NWS) /i.test(line))
  return {
    title: (signatureIndex > 0 ? lines[signatureIndex - 1] : null) ?? product.value?.name ?? 'Forecast discussion',
    signature: signatureIndex >= 0 ? lines[signatureIndex] : null
  }
})

const backTo = computed(() => sectionPath('news', activeToken.value))

useSeoMeta({
  title: () => heading.value.signature ? `${heading.value.title} · ${heading.value.signature}` : heading.value.title,
  description: () => `${heading.value.title} from the ${heading.value.signature ?? 'National Weather Service'}, as written.`
})
</script>

<template>
  <UContainer
    v-if="product"
    class="flex flex-col gap-4 py-4 sm:py-5"
  >
    <NuxtLink
      :to="backTo"
      class="tui-label self-start transition-colors hover:text-accent"
    >
      ← All news
    </NuxtLink>

    <div>
      <p class="tui-label">
        {{ heading.signature ?? product.office ?? 'NOAA' }}
      </p>
      <h1 class="mt-1 num-display text-hero leading-tight sm:text-big">
        {{ heading.title }}
      </h1>
      <p class="mt-2 text-meta text-faint">
        Issued {{ formatRelativeTime(product.issued, now) }} ·
        <a
          :href="product.url"
          target="_blank"
          rel="noopener"
          class="text-muted underline-offset-2 transition-colors hover:text-accent hover:underline"
        >On the agency's site ↗</a>
      </p>
    </div>

    <article class="border border-line bg-raised p-4 sm:p-6">
      <!-- As written: hard-wrapped at about 70 columns. Wrapping is allowed so a phone does not
           scroll sideways. -->
      <pre class="max-w-[80ch] font-mono text-small leading-relaxed wrap-break-word whitespace-pre-wrap text-body">{{ product.text }}</pre>
    </article>

    <p class="text-meta text-faint">
      Text from the National Weather Service product service (api.weather.gov), in the public domain.
    </p>
  </UContainer>
</template>
