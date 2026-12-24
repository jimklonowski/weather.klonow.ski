<script setup lang="ts">
import type { WeatherBundle } from '#shared/types/api'
import { formatLocationName, formatLocationRegion } from '#shared/utils/location'
import { timeZoneAbbreviation } from '#shared/utils/time'

const props = defineProps<{
  bundle: WeatherBundle | null | undefined
  /** Set when loading failed for a reason other than "no such place". */
  failed: boolean
  /** Section name shown above the place name, e.g. "Hourly forecast". */
  heading: string
}>()

defineEmits<{ retry: [] }>()

const locations = useLocationsStore()
const format = useWeatherFormat()
const now = useSuiteNow()
const toast = useToast()

const { alerts, pending: alertsPending } = useLiveAlerts(toRef(props, 'bundle'))

const location = computed(() => props.bundle?.location ?? null)
const timezone = computed(() => props.bundle?.forecast.timezone ?? 'UTC')

const name = computed(() => location.value ? formatLocationName(location.value) : '')
const region = computed(() => {
  if (!location.value) return ''
  // The name already carries the state (US) or the country (elsewhere); show the other one.
  return location.value.countryCode === 'US'
    ? (location.value.country ?? '')
    : (location.value.admin1 ?? formatLocationRegion(location.value))
})
const localTime = computed(() => `${format.time(now.value, timezone.value)} ${timeZoneAbbreviation(now.value, timezone.value)}`)
const isFavorite = computed(() => location.value ? locations.isFavorite(location.value.id) : false)

watch(() => location.value?.id, () => {
  if (location.value) locations.visit(location.value)
}, { immediate: true })

function toggleFavorite() {
  if (!location.value) return
  const added = locations.toggleFavorite(location.value)
  toast.add({
    title: added ? `Saved ${location.value.name}` : `Removed ${location.value.name}`,
    icon: added ? 'i-lucide-star' : 'i-lucide-star-off',
    color: 'neutral',
    duration: 2500
  })
}
</script>

<template>
  <UContainer class="flex flex-col gap-5 py-4 sm:py-5">
    <template v-if="bundle && location">
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div class="min-w-0">
          <p class="tui-label">
            {{ heading }}
          </p>
          <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
            <h1 class="num-display text-hero leading-tight sm:text-big">
              {{ name }}
            </h1>
            <button
              type="button"
              class="tui-btn"
              :class="{ 'tui-btn-accent': isFavorite }"
              :aria-label="isFavorite ? `Remove ${location.name} from favorites` : `Add ${location.name} to favorites`"
              :aria-pressed="isFavorite"
              @click="toggleFavorite"
            >
              <span aria-hidden="true">{{ isFavorite ? '★' : '☆' }}</span>
              {{ isFavorite ? 'Saved' : 'Save' }}
            </button>
          </div>
        </div>
        <p class="text-small text-muted">
          <span v-if="region">{{ region }} · </span>Local time <span class="text-dim">{{ localTime }}</span>
        </p>
      </div>

      <AlertBanner
        :alerts="alerts ?? bundle.alerts"
        :timezone="timezone"
        :pending="alertsPending"
      />

      <slot
        :bundle="bundle"
        :timezone="timezone"
        :now="now"
        :alerts="(alerts ?? bundle.alerts).alerts"
      />
    </template>

    <div
      v-else-if="failed"
      class="mx-auto mt-8 flex w-full max-w-lg flex-col items-start gap-3 border border-dashed border-line-input p-5"
    >
      <h1 class="text-prose font-medium tracking-[0.12em] text-warn uppercase">
        The forecast could not be loaded
      </h1>
      <p class="text-small text-muted">
        The weather provider is not responding right now. This is usually brief.
      </p>
      <button
        type="button"
        class="tui-btn tui-btn-accent"
        @click="$emit('retry')"
      >
        ⟳ Try again
      </button>
    </div>

    <div
      v-else
      class="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Loading forecast"
    >
      <USkeleton class="h-10 w-72" />
      <USkeleton class="h-56 w-full" />
      <USkeleton class="h-40 w-full" />
      <USkeleton class="h-96 w-full" />
    </div>
  </UContainer>
</template>
