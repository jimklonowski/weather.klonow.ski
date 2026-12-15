<script setup lang="ts">
import type { WeatherLocation } from '#shared/types/weather'
import { formatLocationName, formatLocationRegion } from '#shared/utils/location'

const locations = useLocationsStore()
const { pathForLocation } = useLocationNav()

const favoriteIds = computed(() => new Set(locations.favorites.map(location => location.id)))
const recents = computed(() => locations.recents.filter(location => !favoriteIds.value.has(location.id)))
const isEmpty = computed(() => !locations.favorites.length && !recents.value.length)

function region(location: WeatherLocation): string {
  return formatLocationRegion(location)
}

const ROW = 'flex min-w-0 flex-1 flex-col px-2 py-1.5 transition-colors hover:bg-row-hover'
</script>

<template>
  <UPopover :content="{ align: 'end' }">
    <button
      type="button"
      class="tui-btn h-10"
      aria-label="Saved locations"
    >
      <UIcon
        name="i-lucide-star"
        class="size-4"
      />
      <span class="hidden lg:inline">Saved</span>
    </button>

    <template #content="{ close }">
      <div class="w-80 max-w-[calc(100vw-2rem)] p-2">
        <p
          v-if="isEmpty"
          class="px-2 py-6 text-center text-small text-muted"
        >
          Places you view appear here.<br>
          Star a location to keep it.
        </p>

        <section v-if="locations.favorites.length">
          <h2 class="tui-label px-2 py-1.5">
            Favorites
          </h2>
          <ul>
            <li
              v-for="location in locations.favorites"
              :key="location.id"
              class="flex items-center gap-1"
            >
              <NuxtLink
                :to="pathForLocation(location.id)"
                :class="ROW"
                @click="close"
              >
                <span class="truncate text-small text-hi">{{ formatLocationName(location) }}</span>
                <span
                  v-if="region(location)"
                  class="truncate text-meta text-muted"
                >{{ region(location) }}</span>
              </NuxtLink>
              <UButton
                icon="i-lucide-star-off"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`Remove ${location.name} from favorites`"
                @click="locations.removeFavorite(location.id)"
              />
            </li>
          </ul>
        </section>

        <section
          v-if="recents.length"
          :class="{ 'mt-2 border-t border-line pt-2': locations.favorites.length }"
        >
          <div class="flex items-center justify-between px-2 py-1.5">
            <h2 class="tui-label">
              Recent
            </h2>
            <button
              type="button"
              class="tap cursor-pointer text-meta text-muted transition-colors hover:text-accent"
              @click="locations.clearRecents()"
            >
              clear
            </button>
          </div>
          <ul>
            <li
              v-for="location in recents"
              :key="location.id"
              class="flex items-center gap-1"
            >
              <NuxtLink
                :to="pathForLocation(location.id)"
                :class="ROW"
                @click="close"
              >
                <span class="truncate text-small text-hi">{{ formatLocationName(location) }}</span>
                <span
                  v-if="region(location)"
                  class="truncate text-meta text-muted"
                >{{ region(location) }}</span>
              </NuxtLink>
              <UButton
                icon="i-lucide-star"
                color="neutral"
                variant="ghost"
                size="sm"
                :aria-label="`Add ${location.name} to favorites`"
                @click="locations.toggleFavorite(location)"
              />
            </li>
          </ul>
        </section>
      </div>
    </template>
  </UPopover>
</template>
