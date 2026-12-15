<script setup lang="ts">
/**
 * News aggregation comes after the core forecast experience. Until then this page points at the
 * official sources rather than pretending to cover the news.
 */
const sources = [
  {
    title: 'Active alerts',
    agency: 'National Weather Service',
    description: 'Every warning, watch and advisory currently in effect across the United States.',
    to: 'https://www.weather.gov/alerts',
    icon: 'i-lucide-siren'
  },
  {
    title: 'National forecast discussion',
    agency: 'Weather Prediction Center',
    description: 'The short-range outlook, heavy rain and winter weather forecasts, written by forecasters.',
    to: 'https://www.wpc.ncep.noaa.gov/',
    icon: 'i-lucide-map'
  },
  {
    title: 'Severe storms',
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
    title: 'Longer-range outlooks',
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
  title: 'Weather news',
  description: 'Official weather discussions and outlooks from NOAA.'
})
</script>

<template>
  <UContainer class="flex flex-col gap-5 py-4 sm:py-5">
    <div>
      <p class="tui-label">
        News
      </p>
      <h1 class="mt-1 num-display text-hero leading-tight sm:text-big">
        Weather news
      </h1>
      <p class="mt-3 max-w-2xl text-dim">
        A news feed is planned but not built yet. In the meantime, these are the official sources forecasters
        and newsrooms work from. All of them cover the United States and open on the agency's own site.
      </p>
    </div>

    <section class="flex flex-col gap-2.5">
      <TuiHeader
        as="h2"
        label="Official sources"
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
