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
const now = useNow()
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
  <UContainer class="space-y-5 py-5">
    <template v-if="bundle && location">
      <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div class="min-w-0">
          <p class="text-sm font-medium text-muted">
            {{ heading }}
          </p>
          <div class="flex items-center gap-1">
            <h1 class="font-display text-2xl font-semibold tracking-tight text-highlighted sm:text-3xl">
              {{ name }}
            </h1>
            <UTooltip :text="isFavorite ? 'Remove from favorites' : 'Add to favorites'">
              <UButton
                icon="i-lucide-star"
                :color="isFavorite ? 'primary' : 'neutral'"
                :variant="isFavorite ? 'soft' : 'ghost'"
                :aria-label="isFavorite ? `Remove ${location.name} from favorites` : `Add ${location.name} to favorites`"
                :aria-pressed="isFavorite"
                @click="toggleFavorite"
              />
            </UTooltip>
          </div>
        </div>
        <p class="text-sm text-muted">
          <span v-if="region">{{ region }} · </span>Local time {{ localTime }}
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

    <UCard
      v-else-if="failed"
      class="mx-auto mt-10 max-w-lg text-center"
    >
      <UIcon
        name="i-lucide-cloud-off"
        class="mx-auto size-10 text-muted"
      />
      <h1 class="mt-3 font-display text-xl font-semibold text-highlighted">
        The forecast could not be loaded
      </h1>
      <p class="mt-1 text-sm text-muted">
        The weather provider is not responding right now. This is usually brief.
      </p>
      <UButton
        label="Try again"
        icon="i-lucide-rotate-cw"
        class="mt-4"
        @click="$emit('retry')"
      />
    </UCard>

    <div
      v-else
      class="space-y-5"
      aria-busy="true"
      aria-label="Loading forecast"
    >
      <USkeleton class="h-10 w-72" />
      <USkeleton class="h-56 w-full rounded-2xl" />
      <USkeleton class="h-40 w-full rounded-2xl" />
      <USkeleton class="h-96 w-full rounded-2xl" />
    </div>
  </UContainer>
</template>
