<script setup lang="ts">
import type { RadarFrame, RadarFrameSet, RadarWarning, RadarWarningsResult, WarningKind, WeatherLocation } from '#shared/types/weather'
import { CONUS_RADAR_BOUNDS, formatLocationName, isWithinBounds } from '#shared/utils/location'
import { LEGEND_MAX_DBZ, MIN_DISPLAY_DBZ, legendGradient, radarFrameKey } from '#shared/utils/radar'
import { formatRelativeTime, formatTimeFromNow, timeZoneAbbreviation } from '#shared/utils/time'

type Mode = 'observed' | 'forecast'

const STEP_MS = 500
/** Ticks to rest on the newest frame before the loop restarts. */
const HOLD_TICKS = 3
/** Ticks playback waits for a frame that is still loading before moving on without it. */
const LOAD_WAIT_TICKS = 6
const REFRESH_MS = 2 * 60 * 1000

/**
 * The key to the radar imagery, drawn from the same palette the tiles are painted with
 * (shared/utils/radar.ts), so it cannot disagree with them. Literal colors, and they have to be:
 * the pixels arrive in exactly these colors whatever the theme. A key that moved with the mode
 * would lie.
 */
const LEGEND = legendGradient()

/** Warning kinds in the order the key lists them, with the class of the token each is drawn in. */
const WARNING_KEY: { kind: WarningKind, label: string, swatch: string }[] = [
  { kind: 'tornado', label: 'Tornado', swatch: 'bg-danger' },
  { kind: 'severe-thunderstorm', label: 'Severe storm', swatch: 'bg-ember' },
  { kind: 'flood', label: 'Flood', swatch: 'bg-accent' },
  { kind: 'winter', label: 'Snow squall', swatch: 'bg-warn' },
  { kind: 'other', label: 'Other', swatch: 'bg-dim' }
]

const route = useRoute()
const locations = useLocationsStore()
const format = useWeatherFormat()
const now = useSuiteNow()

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

// Warning outlines: optional, so the radar never waits for them.
const { data: warningSet, refresh: refreshWarnings } = useFetch<RadarWarningsResult>('/api/radar/warnings', {
  server: false,
  lazy: true
})

const mode = ref<Mode>('observed')
const index = ref(0)
const playing = ref(false)
/** Set once the visitor plays or scrubs: from then on every frame is loaded. */
const preload = ref(false)
let hold = 0
let waited = 0

const frames = computed<RadarFrame[]>(() => frameSet.value?.[mode.value] ?? [])
const frame = computed(() => frames.value[index.value] ?? null)
const lastIndex = computed(() => Math.max(0, frames.value.length - 1))

/** Frames whose tiles for the current view are on the map (reported by RadarMap). */
const loadedKeys = ref(new Set<string>())
function onLoaded(keys: string[]) {
  loadedKeys.value = new Set(keys)
}
const loadedCount = computed(() => frames.value.filter(item => loadedKeys.value.has(radarFrameKey(item))).length)
const buffering = computed(() => preload.value && frames.value.length > 1 && loadedCount.value < frames.value.length)

const showWarnings = ref(true)
const warnings = computed<RadarWarning[]>(() => warningSet.value?.warnings ?? [])
const selectedIds = ref<string[]>([])
const selected = computed(() => selectedIds.value
  .map(id => warnings.value.find(warning => warning.id === id))
  .filter(warning => warning !== undefined))

watch(showWarnings, (value) => {
  if (!value) selectedIds.value = []
})
// A warning that has expired or been cancelled leaves the card with it.
watch(warnings, () => {
  selectedIds.value = selectedIds.value.filter(id => warnings.value.some(warning => warning.id === id))
})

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
  if (index.value >= lastIndex.value && hold < HOLD_TICKS) {
    hold++
    return
  }
  const next = index.value >= lastIndex.value ? 0 : index.value + 1
  // Hold on the current picture while the next is still arriving, rather than show an empty map;
  // after a few ticks move on anyway, so one slow tile cannot stall the loop.
  const upcoming = frames.value[next]
  if (upcoming && !loadedKeys.value.has(radarFrameKey(upcoming)) && waited < LOAD_WAIT_TICKS) {
    waited++
    return
  }
  waited = 0
  hold = 0
  index.value = next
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
    if (visibility.value !== 'visible') return
    // Warnings are re-checked even mid-loop: they are the part where minutes matter.
    refreshWarnings()
    if (!playing.value) refresh()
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

function clockLabel(time: string): string {
  return `${format.time(time, timezone.value)} ${timeZoneAbbreviation(time, timezone.value)}`
}

const frameLabel = computed(() => {
  const current = frame.value
  if (!current) return ''
  if (current.time) return clockLabel(current.time)
  return current.leadMinutes === null ? '' : leadLabel(current.leadMinutes)
})

/** Under the time: how long ago a scan was taken, or how far ahead a simulation looks. */
const frameNote = computed(() => {
  const current = frame.value
  if (!current) return ''
  if (current.kind === 'observed') return current.time ? formatRelativeTime(current.time, now.value) : ''
  if (!current.time) return 'after the model run'
  const fromNow = formatTimeFromNow(current.time, now.value)
  return fromNow === 'now' ? 'about now' : fromNow
})

const forecastDescription = computed(() => {
  const run = frameSet.value?.forecastRun
  if (!run) return frameSet.value?.forecastNote ?? 'Simulated reflectivity from a forecast model. Real storms will differ in timing and position.'
  return `Simulated reflectivity from the HRRR model run that started at ${clockLabel(run)}, shown at the times it forecasts. `
    + 'Real storms will differ in timing and position.'
})

function warningUntil(warning: RadarWarning): string | null {
  return warning.expires ? `Until ${format.dateTime(warning.expires, timezone.value)}` : null
}

const warningCount = computed(() => warnings.value.length)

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
      :description="forecastDescription"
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
            :warnings="warnings"
            :show-warnings="showWarnings"
            @loaded="onLoaded"
            @select="selectedIds = $event"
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
            v-if="frameNote"
            class="text-meta text-muted"
          >
            {{ frameNote }}
          </p>
        </div>

        <!-- The warnings under the last click on the map. -->
        <div
          v-if="selected.length"
          class="absolute inset-x-3 bottom-3 flex max-h-[45%] max-w-md flex-col gap-2 overflow-y-auto border border-line-accent bg-raised p-3 shadow-(--panel-shadow) sm:inset-e-auto"
          role="region"
          aria-label="Warnings at this spot"
        >
          <div class="flex items-center justify-between gap-3">
            <p class="tui-label">
              {{ selected.length === 1 ? 'Warning' : `${selected.length} warnings` }} here
            </p>
            <UButton
              icon="i-lucide-x"
              color="neutral"
              variant="ghost"
              size="xs"
              aria-label="Close"
              @click="selectedIds = []"
            />
          </div>
          <div
            v-for="warning in selected"
            :key="warning.id"
            class="flex flex-col gap-0.5 border-t border-line pt-2 first-of-type:border-t-0 first-of-type:pt-0"
          >
            <p class="flex items-center gap-2 font-medium text-hi">
              <span
                class="size-2.5 shrink-0"
                :class="WARNING_KEY.find(entry => entry.kind === warning.kind)?.swatch"
                aria-hidden="true"
              />
              {{ warning.event }}
            </p>
            <p
              v-if="warningUntil(warning)"
              class="text-small text-dim"
            >
              {{ warningUntil(warning) }}
            </p>
            <p
              v-if="warning.areaDescription"
              class="line-clamp-2 text-meta text-muted"
            >
              {{ warning.areaDescription }}
            </p>
            <p
              v-if="warning.sender"
              class="text-meta text-faint"
            >
              {{ warning.sender }}
            </p>
          </div>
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
          :aria-label="`Colour scale: precipitation intensity from light (${MIN_DISPLAY_DBZ} dBZ) to extreme (${LEGEND_MAX_DBZ} dBZ)`"
          :title="`${MIN_DISPLAY_DBZ} to ${LEGEND_MAX_DBZ} dBZ`"
        >
          <span>Light</span>
          <span
            class="h-2.5 w-32 border border-line"
            :style="{ backgroundImage: LEGEND }"
          />
          <span>Extreme</span>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-3.5 py-2.5 sm:px-5">
        <button
          type="button"
          class="tui-btn"
          :aria-pressed="showWarnings"
          @click="showWarnings = !showWarnings"
        >
          <UIcon
            :name="showWarnings ? 'i-lucide-square-check' : 'i-lucide-square'"
            class="size-3.5"
          />
          Warnings
        </button>
        <ul
          v-if="showWarnings"
          class="flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-muted"
          aria-label="Warning colours"
        >
          <li
            v-for="entry in WARNING_KEY"
            :key="entry.kind"
            class="flex items-center gap-1.5"
          >
            <span
              class="size-2.5"
              :class="entry.swatch"
              aria-hidden="true"
            />
            {{ entry.label }}
          </li>
        </ul>
        <p
          class="text-meta text-faint sm:ms-auto"
          aria-live="polite"
        >
          <template v-if="buffering">
            Loading frames, {{ loadedCount }} of {{ frames.length }}
          </template>
          <template v-else-if="warningSet?.status === 'unavailable'">
            Warnings could not be loaded right now.
          </template>
          <template v-else-if="warningSet && showWarnings">
            {{ warningCount === 0 ? 'No storm-based warnings in effect.' : `${warningCount} storm-based ${warningCount === 1 ? 'warning' : 'warnings'} in effect. Select one for details.` }}
          </template>
        </p>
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
      Returns under {{ MIN_DISPLAY_DBZ }} dBZ (mostly insects, birds and ground clutter) are left out.
      Warning outlines from the National Weather Service.
      Base map by OpenFreeMap, © OpenMapTiles, data from OpenStreetMap contributors.
      Frame list updated {{ formatRelativeTime(frameSet.fetchedAt, now) }}.
    </p>
  </UContainer>
</template>
