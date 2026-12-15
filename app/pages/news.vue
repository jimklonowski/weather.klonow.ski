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
  <UContainer class="space-y-6 py-6">
    <div>
      <h1 class="font-display text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
        Weather news
      </h1>
      <p class="mt-2 max-w-2xl text-muted">
        A news feed is planned but not built yet. In the meantime, these are the official sources forecasters
        and newsrooms work from. All of them cover the United States and open on the agency's own site.
      </p>
    </div>

    <ul class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <li
        v-for="source in sources"
        :key="source.to"
      >
        <a
          :href="source.to"
          target="_blank"
          rel="noopener"
          class="flex h-full flex-col rounded-2xl border border-default bg-default p-5 outline-primary transition-colors hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <UIcon
            :name="source.icon"
            class="size-6 text-primary"
          />
          <span class="mt-3 flex items-center gap-1.5 font-display text-lg font-semibold text-highlighted">
            {{ source.title }}
            <UIcon
              name="i-lucide-arrow-up-right"
              class="size-4 text-muted"
            />
          </span>
          <span class="text-sm font-medium text-toned">{{ source.agency }}</span>
          <span class="mt-2 text-sm text-muted">{{ source.description }}</span>
        </a>
      </li>
    </ul>
  </UContainer>
</template>
