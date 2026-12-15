<script setup lang="ts">
import type { RadarFrame, RadarFrameSet, WeatherLocation } from '#shared/types/weather'
import { CONUS_RADAR_BOUNDS, formatLocationName, isWithinBounds } from '#shared/utils/location'
import { formatRelativeTime, timeZoneAbbreviation } from '#shared/utils/time'

type Mode = 'observed' | 'forecast'

const STEP_MS = 500
/** Ticks to rest on the newest frame before the loop restarts. */
const HOLD_TICKS = 3
const REFRESH_MS = 2 * 60 * 1000

/**
 * NWS base-reflectivity scale, light to extreme (5 to 70 dBZ in steps of 5). The one place on the
 * site with literal colors, and it has to be: this is the key to the radar imagery, whose pixels
 * arrive in exactly these colors whatever the theme. A key that moved with the mode would lie.
 */
const REFLECTIVITY = [
  '#04e9e7', '#019ff4', '#0300f4', '#02fd02', '#01c501', '#008e00', '#fdf802',
  '#e5bc00', '#fd9500', '#fd0000', '#d40000', '#bc0000', '#f800fd', '#9854c6'
]

const route = useRoute()
const locations = useLocationsStore()
const format = useWeatherFormat()
const now = useNow()

const token = computed(() => typeof route.params.loc === 'string' && route.params.loc ? route.params.loc : null)

// The place is optional: without one the page shows the national composite.
const { data: location, error: locationError } = await useAsyncData(
  () => `radar-location:${token.value ?? ''}`,
  () => token.value
    ? $fetch<WeatherLocation>('/api/locations/resolve', { query: { loc: token.value } })
    : Promise.resolve(null),
  { watch: [token] }
)
throwIfLocationNotFound(locationError.value)

watch(() => location.value?.id, () => {
  if (location.value) locations.visit(location.value)
}, { immediate: true })

// Frame lists change every few minutes and mean nothing without the client-side map.
const { data: frameSet, error: framesError, status, refresh } = useFetch<RadarFrameSet>('/api/radar/frames', {
  server: false,
  lazy: true
})

const mode = ref<Mode>('observed')
const index = ref(0)
const playing = ref(false)
/** Set once the visitor plays or scrubs: from then on every frame is loaded. */
const preload = ref(false)
let hold = 0

const frames = computed<RadarFrame[]>(() => frameSet.value?.[mode.value] ?? [])
const frame = computed(() => frames.value[index.value] ?? null)
const lastIndex = computed(() => Math.max(0, frames.value.length - 1))

/** Observed loops open on the newest scan; simulations on the nearest lead time. */
function resetIndex() {
  index.value = mode.value === 'observed' ? lastIndex.value : 0
}

watch(mode, () => {
  playing.value = false
  resetIndex()
})

watch(frames, (_, previous) => {
  // After a refresh, keep showing "the latest" if that is what was on screen.
  const wasLatest = !previous?.length || index.value >= previous.length - 1
  if (mode.value === 'observed' && wasLatest) index.value = lastIndex.value
  else index.value = Math.min(index.value, lastIndex.value)
})

const { pause, resume } = useIntervalFn(() => {
  if (frames.value.length < 2) return
  if (index.value >= lastIndex.value) {
    if (hold < HOLD_TICKS) {
      hold++
      return
    }
    hold = 0
    index.value = 0
    return
  }
  index.value++
}, STEP_MS, { immediate: false })

watch(playing, (value) => {
  if (value) {
    preload.value = true
    hold = 0
    resume()
  }
  else {
    pause()
  }
})

function scrub(value: number | undefined) {
  if (value === undefined) return
  playing.value = false
  preload.value = true
  index.value = value
}

function step(delta: number) {
  playing.value = false
  preload.value = true
  index.value = (index.value + delta + frames.value.length) % frames.value.length
}

if (import.meta.client) {
  const visibility = useDocumentVisibility()
  useIntervalFn(() => {
    if (visibility.value === 'visible' && !playing.value) refresh()
  }, REFRESH_MS)
}

// Radar times are shown in the place's zone, or the visitor's own when no place is chosen.
const timezone = computed(() => location.value?.timezone
  ?? (import.meta.client ? Intl.DateTimeFormat().resolvedOptions().timeZone : 'UTC'))

function leadLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `+${rest} min`
  return rest === 0 ? `+${hours} h` : `+${hours} h ${rest} min`
}

const frameLabel = computed(() => {
  const current = frame.value
  if (!current) return ''
  if (current.kind === 'forecast') return current.leadMinutes === null ? '' : leadLabel(current.leadMinutes)
  if (!current.time) return ''
  return `${format.time(current.time, timezone.value)} ${timeZoneAbbreviation(current.time, timezone.value)}`
})

const frameAge = computed(() => frame.value?.kind === 'observed' && frame.value.time
  ? formatRelativeTime(frame.value.time, now.value)
  : '')

const source = computed(() => mode.value === 'observed' ? frameSet.value?.observedSource : frameSet.value?.forecastSource)
const outsideCoverage = computed(() => location.value ? !isWithinBounds(location.value, CONUS_RADAR_BOUNDS) : false)
const placeName = computed(() => location.value ? formatLocationName(location.value) : null)

const modes: { label: string, value: Mode }[] = [
  { label: 'Observed', value: 'observed' },
  { label: 'Forecast', value: 'forecast' }
]

useSeoMeta({
  title: () => placeName.value ? `${placeName.value} radar` : 'Radar',
  description: () => placeName.value
    ? `Weather radar loop for ${placeName.value}.`
    : 'Weather radar loop for the contiguous United States.'
})
</script>

<template>
  <UContainer class="flex flex-col gap-4 py-4 sm:py-5">
    <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div class="min-w-0">
        <p class="tui-label">
          Radar
        </p>
        <h1 class="mt-1 num-display text-hero leading-tight sm:text-big">
          {{ placeName ?? 'United States' }}
        </h1>
      </div>
      <SegmentedControl
        v-model="mode"
        :options="modes"
        label="Show"
      />
    </div>

    <UAlert
      v-if="outsideCoverage"
      color="neutral"
      variant="subtle"
      icon="i-lucide-info"
      title="No radar for this place"
      :description="`Radar imagery covers the contiguous United States only, so there is none for ${placeName}. The map shows the US composite instead.`"
    />

    <UAlert
      v-if="mode === 'forecast'"
      color="warning"
      variant="subtle"
      icon="i-lucide-flask-conical"
      title="This is a model simulation, not radar"
      :description="frameSet?.forecastNote ?? 'Simulated reflectivity from a forecast model. Real storms will differ in timing and position.'"
    />

    <section class="border border-line bg-raised">
      <div class="relative h-[62svh] min-h-96 bg-inset">
        <ClientOnly>
          <RadarMap
            v-if="frameSet"
            :frames="frames"
            :index="index"
            :preload="preload"
            :center="location ?? null"
            :attribution="`Radar: ${source?.name ?? 'Iowa Environmental Mesonet'}`"
          />
          <div
            v-else-if="framesError"
            class="flex size-full flex-col items-center justify-center gap-2 p-6 text-center"
          >
            <UIcon
              name="i-lucide-cloud-off"
              class="size-6 text-muted"
            />
            <p class="font-medium tracking-[0.12em] text-warn uppercase">
              Radar could not be loaded
            </p>
            <p class="max-w-sm text-small text-muted">
              The radar provider is not responding right now. This is usually brief.
            </p>
            <button
              type="button"
              class="tui-btn tui-btn-accent mt-2"
              :disabled="status === 'pending'"
              @click="refresh()"
            >
              ⟳ Try again
            </button>
          </div>
          <USkeleton
            v-else
            class="size-full"
          />
          <template #fallback>
            <USkeleton class="size-full" />
          </template>
        </ClientOnly>

        <div
          v-if="frame"
          class="pointer-events-none absolute inset-s-3 top-3 border border-line-accent bg-raised px-3 py-2 shadow-(--panel-shadow)"
          aria-live="off"
        >
          <p
            class="flex items-center gap-1.5 text-label font-medium tracking-[0.14em] uppercase"
            :class="mode === 'observed' ? 'text-accent' : 'text-warn'"
          >
            <span
              v-if="mode === 'observed'"
              class="glow-dot size-1.5 rounded-full bg-accent"
            />
            {{ mode === 'observed' ? 'Observed radar' : 'Model simulation' }}
          </p>
          <p class="num-display text-stat leading-snug">
            {{ frameLabel }}
          </p>
          <p
            v-if="frameAge"
            class="text-meta text-muted"
          >
            {{ frameAge }}
          </p>
          <p
            v-else-if="mode === 'forecast'"
            class="text-meta text-muted"
          >
            after the model run
          </p>
        </div>
      </div>

      <div
        v-if="frames.length"
        class="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-line px-3.5 py-3 sm:px-5"
      >
        <div class="flex items-center gap-1">
          <UButton
            :icon="playing ? 'i-lucide-pause' : 'i-lucide-play'"
            :aria-label="playing ? 'Pause the loop' : 'Play the loop'"
            :disabled="frames.length < 2"
            @click="playing = !playing"
          />
          <UButton
            icon="i-lucide-chevron-left"
            color="neutral"
            variant="ghost"
            aria-label="Previous frame"
            :disabled="frames.length < 2"
            @click="step(-1)"
          />
          <UButton
            icon="i-lucide-chevron-right"
            color="neutral"
            variant="ghost"
            aria-label="Next frame"
            :disabled="frames.length < 2"
            @click="step(1)"
          />
        </div>

        <USlider
          :model-value="index"
          :min="0"
          :max="lastIndex"
          :step="1"
          :disabled="frames.length < 2"
          :aria-label="mode === 'observed' ? 'Radar time' : 'Forecast lead time'"
          :aria-valuetext="frameLabel"
          class="min-w-40 flex-1"
          @update:model-value="scrub"
        />

        <div
          class="flex items-center gap-2 text-meta text-muted"
          role="img"
          aria-label="Colour scale: precipitation intensity from light to extreme"
        >
          <span>Light</span>
          <span class="flex h-2.5 w-32 border border-line">
            <span
              v-for="color in REFLECTIVITY"
              :key="color"
              class="flex-1"
              :style="{ backgroundColor: color }"
            />
          </span>
          <span>Extreme</span>
        </div>
      </div>
    </section>

    <p
      v-if="frameSet"
      class="text-meta text-faint"
    >
      {{ mode === 'observed' ? 'Radar' : 'Simulation' }} imagery from
      <a
        v-if="source"
        :href="source.url"
        target="_blank"
        rel="noopener"
        class="text-muted underline-offset-2 transition-colors hover:text-accent hover:underline"
      >{{ source.name }}</a>.
      Base map by OpenFreeMap, © OpenMapTiles, data from OpenStreetMap contributors.
      Frame list updated {{ formatRelativeTime(frameSet.fetchedAt, now) }}.
    </p>
  </UContainer>
</template>
