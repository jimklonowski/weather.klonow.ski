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

// A place card: the raised surface, its border lit in the accent under the pointer.
const PLACE = 'block border border-line bg-raised px-3.5 py-2.5 transition-colors hover:border-line-accent hover:bg-row-hover'

useSeoMeta({ title: 'Weather, without the noise' })
</script>

<template>
  <UContainer class="flex flex-col gap-8 py-8 sm:py-12">
    <div class="flex max-w-2xl flex-col items-start gap-4">
      <AppLogo class="size-12 border border-line-accent" />
      <h1 class="num-display text-display leading-tight text-balance sm:text-giant">
        Weather, without the noise.
      </h1>
      <p class="text-pretty text-dim">
        Current conditions, hour-by-hour and 10-day forecasts, radar and official alerts. No ads, no tracking, no account.
      </p>
      <div class="flex flex-wrap items-center gap-3">
        <button
          type="button"
          class="tui-btn tui-btn-accent min-h-10 px-4"
          :disabled="locating"
          @click="locate"
        >
          <UIcon
            :name="locating ? 'i-lucide-loader-circle' : 'i-lucide-locate-fixed'"
            class="size-4"
            :class="{ 'animate-spin motion-reduce:animate-none': locating }"
          />
          Use my location
        </button>
        <span class="text-small text-muted">or search for a place above</span>
      </div>
    </div>

    <section
      v-if="saved.length"
      class="flex flex-col gap-2.5"
    >
      <TuiHeader
        as="h2"
        label="Your places"
        fill
      />
      <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-8">
        <li
          v-for="location in saved"
          :key="location.id"
        >
          <NuxtLink
            :to="`/today/${encodeURI(location.id)}`"
            :class="PLACE"
          >
            <span class="block truncate text-hi">{{ formatLocationName(location) }}</span>
            <span class="block truncate text-meta text-muted">{{ formatLocationRegion(location) || 'Saved place' }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-2.5">
      <TuiHeader
        as="h2"
        label="Or start with a city"
        fill
      />
      <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 2xl:grid-cols-10">
        <li
          v-for="city in cities"
          :key="city.token"
        >
          <NuxtLink
            :to="`/today/${city.token}`"
            :class="PLACE"
          >
            <span class="block truncate text-hi">{{ city.name }}</span>
            <span class="block truncate text-meta text-muted">{{ city.region }}</span>
          </NuxtLink>
        </li>
      </ul>
    </section>
  </UContainer>
</template>
