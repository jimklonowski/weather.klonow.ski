<script setup lang="ts">
import { formatLocationName, formatLocationRegion, parseLocationToken } from '#shared/utils/location'

const locations = useLocationsStore()
const { locating, locate } = useGeolocate()

// Returning visitors go straight to the place they last looked at.
const last = locations.lastLocationId
if (last && parseLocationToken(last)) {
  await navigateTo(`/today/${encodeURI(last)}`, { redirectCode: 302, replace: true })
}

const cities = [
  { name: 'New York', region: 'New York', token: 'new-york-new-york-us-g5128581' },
  { name: 'Los Angeles', region: 'California', token: 'los-angeles-california-us-g5368361' },
  { name: 'Chicago', region: 'Illinois', token: 'chicago-illinois-us-g4887398' },
  { name: 'Denver', region: 'Colorado', token: 'denver-colorado-us-g5419384' },
  { name: 'Miami', region: 'Florida', token: 'miami-florida-us-g4164138' },
  { name: 'Seattle', region: 'Washington', token: 'seattle-washington-us-g5809844' },
  { name: 'London', region: 'United Kingdom', token: 'london-england-gb-g2643743' },
  { name: 'Paris', region: 'France', token: 'paris-ile-de-france-region-fr-g2988507' },
  { name: 'Tokyo', region: 'Japan', token: 'tokyo-tokyo-jp-g1850147' },
  { name: 'Sydney', region: 'Australia', token: 'sydney-new-south-wales-au-g2147714' }
]

const saved = computed(() => {
  const seen = new Set<string>()
  return [...locations.favorites, ...locations.recents].filter((location) => {
    if (seen.has(location.id)) return false
    seen.add(location.id)
    return true
  }).slice(0, 8)
})

useSeoMeta({ title: 'Weather, without the noise' })
</script>

<template>
  <UContainer class="py-10 sm:py-16">
    <div class="mx-auto max-w-2xl text-center">
      <AppLogo class="mx-auto size-16" />
      <h1 class="mt-6 font-display text-4xl font-semibold tracking-tight text-balance text-highlighted sm:text-5xl">
        Weather, without the noise.
      </h1>
      <p class="mt-4 text-lg text-pretty text-muted">
        Current conditions, hour-by-hour and 10-day forecasts, radar and official alerts. No ads, no tracking, no account.
      </p>
      <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
        <UButton
          label="Use my location"
          icon="i-lucide-locate-fixed"
          size="xl"
          :loading="locating"
          @click="locate"
        />
        <span class="text-sm text-muted">or search for a place above</span>
      </div>
    </div>

    <section
      v-if="saved.length"
      class="mx-auto mt-12 max-w-4xl"
      aria-labelledby="saved-heading"
    >
      <h2
        id="saved-heading"
        class="text-sm font-medium text-muted"
      >
        Your places
      </h2>
      <ul class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <li
          v-for="location in saved"
          :key="location.id"
        >
          <NuxtLink
            :to="`/today/${encodeURI(location.id)}`"
            class="block rounded-2xl border border-default bg-default px-4 py-3 outline-primary transition-colors hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span class="block truncate font-semibold text-highlighted">{{ formatLocationName(location) }}</span>
            <span class="block truncate text-sm text-muted">{{ formatLocationRegion(location) || 'Saved place' }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section
      class="mx-auto mt-12 max-w-4xl"
      aria-labelledby="cities-heading"
    >
      <h2
        id="cities-heading"
        class="text-sm font-medium text-muted"
      >
        Or start with a city
      </h2>
      <ul class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <li
          v-for="city in cities"
          :key="city.token"
        >
          <NuxtLink
            :to="`/today/${city.token}`"
            class="block rounded-2xl border border-default bg-default px-4 py-3 outline-primary transition-colors hover:border-accented focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <span class="block truncate font-semibold text-highlighted">{{ city.name }}</span>
            <span class="block truncate text-sm text-muted">{{ city.region }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>
  </UContainer>
</template>
