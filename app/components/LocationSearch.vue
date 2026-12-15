<script setup lang="ts">
import type { WeatherLocation } from '#shared/types/weather'
import { formatLocationName, formatLocationRegion } from '#shared/utils/location'

interface PlaceItem {
  label: string
  description?: string
  icon: string
  location: WeatherLocation
}
type MenuItem = PlaceItem | { type: 'label', label: string }

const locations = useLocationsStore()
const { pathForLocation } = useLocationNav()

const term = ref('')
const debouncedTerm = refDebounced(term, 250)
const selected = ref<PlaceItem>()
const results = ref<WeatherLocation[]>([])
const searching = ref(false)
const failed = ref(false)
let sequence = 0

const query = computed(() => term.value.trim())
const isSearching = computed(() => query.value.length >= 2)

watch(debouncedTerm, async (value) => {
  const q = value.trim()
  const id = ++sequence
  failed.value = false
  if (q.length < 2) {
    results.value = []
    searching.value = false
    return
  }
  searching.value = true
  try {
    const response = await $fetch<{ results: WeatherLocation[] }>('/api/locations/search', { query: { q } })
    if (id === sequence) results.value = response.results
  }
  catch {
    if (id === sequence) {
      results.value = []
      failed.value = true
    }
  }
  finally {
    if (id === sequence) searching.value = false
  }
})

function toItem(location: WeatherLocation, icon: string): PlaceItem {
  return {
    label: formatLocationName(location),
    description: formatLocationRegion(location) || undefined,
    icon,
    location
  }
}

const groups = computed<MenuItem[][]>(() => {
  if (isSearching.value) {
    return results.value.length ? [results.value.map(location => toItem(location, 'i-lucide-map-pin'))] : []
  }
  const sections: MenuItem[][] = []
  if (locations.favorites.length) {
    sections.push([{ type: 'label', label: 'Favorites' }, ...locations.favorites.map(location => toItem(location, 'i-lucide-star'))])
  }
  const favoriteIds = new Set(locations.favorites.map(location => location.id))
  const recents = locations.recents.filter(location => !favoriteIds.has(location.id))
  if (recents.length) {
    sections.push([{ type: 'label', label: 'Recent' }, ...recents.map(location => toItem(location, 'i-lucide-history'))])
  }
  return sections
})

const emptyMessage = computed(() => {
  if (!isSearching.value) return 'Type a city or postal code'
  if (failed.value) return 'Search is unavailable right now. Try again in a moment.'
  if (searching.value || debouncedTerm.value !== term.value) return 'Searching…'
  return `No places match “${query.value}”`
})

watch(selected, async (item) => {
  if (!item) return
  selected.value = undefined
  term.value = ''
  await navigateTo(pathForLocation(item.location.id))
})

const { locating, locate } = useGeolocate()
</script>

<template>
  <div class="flex items-center gap-1.5">
    <UInputMenu
      v-model="selected"
      v-model:search-term="term"
      :items="groups"
      :loading="searching"
      :trailing-icon="false"
      :content="{ align: 'start' }"
      :ui="{ base: 'h-10', content: 'min-w-64' }"
      ignore-filter
      open-on-focus
      open-on-click
      size="lg"
      type="search"
      autocomplete="off"
      placeholder="city or postal code…"
      aria-label="Search for a location"
      class="w-full min-w-0"
    >
      <!-- The suite's prompt, as on the portal's filter. -->
      <template #leading>
        <span
          aria-hidden="true"
          class="text-accent"
        >❯</span>
      </template>
      <template #empty>
        <span class="text-muted">{{ emptyMessage }}</span>
      </template>
    </UInputMenu>

    <UTooltip text="Use my location">
      <button
        type="button"
        class="tui-btn size-10 shrink-0 p-0"
        :disabled="locating"
        aria-label="Use my location"
        @click="locate"
      >
        <UIcon
          :name="locating ? 'i-lucide-loader-circle' : 'i-lucide-locate-fixed'"
          class="size-4"
          :class="{ 'animate-spin motion-reduce:animate-none': locating }"
        />
      </button>
    </UTooltip>
  </div>
</template>
