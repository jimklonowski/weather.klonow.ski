<script setup lang="ts">
import type { LocalNews, NationalNews, NewsItem, WeatherLocation } from '#shared/types/weather'
import { formatLocationName } from '#shared/utils/location'
import { formatRelativeTime } from '#shared/utils/time'

/**
 * Weather news, written by NOAA's forecasters rather than by this site: the national centers'
 * discussions and outlooks, and with a place chosen, its forecast office's own discussion. Each
 * item is a few lines taken from the product, in its words, with the full text one click away.
 */

const route = useRoute()
const locations = useLocationsStore()
const now = useSuiteNow()

const token = computed(() => typeof route.params.loc === 'string' && route.params.loc ? route.params.loc : null)

// The place is optional: without one the page shows the national news only.
const { data: location, error: locationError } = await useAsyncData(
  () => `news-location:${token.value ?? ''}`,
  () => token.value
    ? $fetch<WeatherLocation>('/api/locations/resolve', { query: { loc: token.value } })
    : Promise.resolve(null),
  { watch: [token] }
)
throwIfLocationNotFound(locationError.value)

watch(() => location.value?.id, () => {
  if (location.value) locations.visit(location.value)
}, { immediate: true })

const [{ data: national, error: nationalError, status: nationalStatus, refresh: refreshNational }, { data: local }] = await Promise.all([
  useFetch<NationalNews>('/api/news/national'),
  useAsyncData(
    () => `news-local:${location.value?.id ?? ''}`,
    () => location.value
      ? $fetch<LocalNews>('/api/news/local', { query: { lat: location.value.latitude, lon: location.value.longitude } })
      : Promise.resolve(null),
    { watch: [() => location.value?.id] }
  )
])

const placeName = computed(() => location.value ? formatLocationName(location.value) : null)
const timezone = computed(() => location.value?.timezone ?? null)

/** WPC's two-day discussion leads: its headlines are the country's weather story. */
const leadStory = computed<NewsItem | null>(() => national.value?.items.find(item => item.kind === 'short-range') ?? null)
const stories = computed(() => national.value?.items.filter(item => item !== leadStory.value) ?? [])
const hasTropicalItems = computed(() => stories.value.some(item => item.kind === 'tropical-storm' || item.kind === 'tropical-outlook'))

/** "National Weather Service Chicago/Romeoville, IL" → "NWS Chicago/Romeoville, IL". */
const officeLabel = computed(() => local.value?.officeName?.replace(/^National Weather Service /i, 'NWS ') ?? null)

const sources = [
  {
    title: 'Active alerts',
    agency: 'National Weather Service',
    description: 'Every warning, watch and advisory currently in effect across the United States.',
    to: 'https://www.weather.gov/alerts',
    icon: 'i-lucide-siren'
  },
  {
    title: 'Forecast maps',
    agency: 'Weather Prediction Center',
    description: 'Surface fronts, heavy rain and winter weather forecasts as maps.',
    to: 'https://www.wpc.ncep.noaa.gov/',
    icon: 'i-lucide-map'
  },
  {
    title: 'Outlook maps',
    agency: 'Storm Prediction Center',
    description: 'Convective outlooks, tornado and severe thunderstorm watches, and fire weather.',
    to: 'https://www.spc.noaa.gov/',
    icon: 'i-lucide-cloud-lightning'
  },
  {
    title: 'Tropical weather',
    agency: 'National Hurricane Center',
    description: 'Outlooks, advisories and forecast cones for tropical storms and hurricanes.',
    to: 'https://www.nhc.noaa.gov/',
    icon: 'i-lucide-tornado'
  },
  {
    title: 'Outlook maps',
    agency: 'Climate Prediction Center',
    description: 'Temperature and precipitation outlooks from 6 days to several months ahead.',
    to: 'https://www.cpc.ncep.noaa.gov/',
    icon: 'i-lucide-calendar-range'
  },
  {
    title: 'Space weather',
    agency: 'Space Weather Prediction Center',
    description: 'Geomagnetic storms, solar activity and aurora forecasts.',
    to: 'https://www.swpc.noaa.gov/',
    icon: 'i-lucide-sun'
  }
]

useSeoMeta({
  title: () => placeName.value ? `${placeName.value} weather news` : 'Weather news',
  description: () => placeName.value
    ? `Forecast discussions for ${placeName.value} and national outlooks from NOAA forecasters.`
    : 'Forecast discussions and outlooks from NOAA forecasters: the next two days, severe storms, the tropics and space weather.'
})
</script>

<template>
  <UContainer class="flex flex-col gap-6 py-4 sm:py-5">
    <div>
      <p class="tui-label">
        News
      </p>
      <h1 class="mt-1 num-display text-hero leading-tight sm:text-big">
        Weather news
      </h1>
      <p class="mt-3 max-w-2xl text-dim">
        What NOAA's forecasters are saying, newest first: their discussions and outlooks, quoted rather than
        rewritten. Nothing on this page is written by this site.
      </p>
    </div>

    <!-- The place's forecast office. -->
    <section
      v-if="location"
      class="flex flex-col gap-2.5"
    >
      <TuiHeader
        as="h2"
        :label="officeLabel ? `For ${placeName} · ${officeLabel}` : `For ${placeName}`"
        fill
      />
      <ul
        v-if="local?.items.length"
        class="grid gap-2 lg:grid-cols-2"
      >
        <li
          v-for="item in local.items"
          :key="item.id"
        >
          <NewsCard
            :item="item"
            :now="now"
            :timezone="timezone"
          />
        </li>
      </ul>
      <p
        v-else-if="local && !local.supported"
        class="text-small text-muted"
      >
        Local forecast discussions come from National Weather Service offices, which cover the United States
        and its territories. There is none for {{ placeName }}.
      </p>
      <p
        v-else-if="local?.status === 'unavailable'"
        class="text-small text-muted"
      >
        The local forecast office's discussion could not be loaded right now. This is usually brief.
      </p>
      <p
        v-else
        class="text-small text-muted"
      >
        The local forecast office has no recent discussion.
      </p>
    </section>

    <section class="flex flex-col gap-2.5">
      <TuiHeader
        as="h2"
        label="Across the country"
        fill
      />

      <div
        v-if="nationalError && !national"
        class="flex flex-col items-start gap-2 border border-line bg-raised p-4"
      >
        <p class="font-medium tracking-[0.12em] text-warn uppercase">
          The news could not be loaded
        </p>
        <p class="text-small text-muted">
          NOAA's product service is not responding right now. This is usually brief.
        </p>
        <button
          type="button"
          class="tui-btn tui-btn-accent mt-1"
          :disabled="nationalStatus === 'pending'"
          @click="refreshNational()"
        >
          ⟳ Try again
        </button>
      </div>

      <template v-else-if="national">
        <NewsCard
          v-if="leadStory"
          :item="leadStory"
          :now="now"
          :timezone="timezone"
          lead
        />
        <ul
          v-if="stories.length"
          class="grid gap-2 md:grid-cols-2 xl:grid-cols-3"
        >
          <li
            v-for="item in stories"
            :key="item.id"
          >
            <NewsCard
              :item="item"
              :now="now"
              :timezone="timezone"
            />
          </li>
        </ul>
        <p class="flex flex-col gap-0.5 text-meta text-faint">
          <span v-if="national.tropicsQuiet && !hasTropicalItems">
            No tropical cyclones are active in the Atlantic or eastern Pacific.
          </span>
          <span v-if="national.unavailable.length">
            Some products could not be loaded right now and are missing from this list.
          </span>
          <span>
            From the
            <template
              v-for="(source, i) in national.sources"
              :key="source.id"
            ><a
              :href="source.url"
              target="_blank"
              rel="noopener"
              class="text-muted underline-offset-2 transition-colors hover:text-accent hover:underline"
            >{{ source.name.replace(/^NOAA /, '') }}</a>{{ i < national.sources.length - 2 ? ', ' : i === national.sources.length - 2 ? ' and ' : '' }}</template>.
            Updated {{ formatRelativeTime(national.fetchedAt, now) }}.
          </span>
        </p>
      </template>

      <USkeleton
        v-else
        class="h-64 w-full"
      />
    </section>

    <section class="flex flex-col gap-2.5">
      <TuiHeader
        as="h2"
        label="More from NOAA"
        fill
      />
      <ul class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <li
          v-for="source in sources"
          :key="source.to"
        >
          <a
            :href="source.to"
            target="_blank"
            rel="noopener"
            class="group flex h-full flex-col gap-1 border border-line bg-raised p-4 transition-colors hover:border-line-accent hover:bg-row-hover"
          >
            <span class="tui-label flex items-center gap-2">
              <UIcon
                :name="source.icon"
                class="size-4 text-accent"
              />
              <span class="flex-1 truncate">{{ source.agency }}</span>
              <span
                aria-hidden="true"
                class="text-muted transition-colors group-hover:text-accent"
              >↗</span>
            </span>
            <span class="mt-1 num-display text-title leading-tight">{{ source.title }}</span>
            <span class="text-small text-muted">{{ source.description }}</span>
          </a>
        </li>
      </ul>
    </section>
  </UContainer>
</template>
