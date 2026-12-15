<script setup lang="ts">
import type { WeatherBundle } from '#shared/types/api'
import type { WeatherAlert } from '#shared/types/weather'
import { resolveCurrent } from '#shared/utils/forecast'
import type { HeadsUpKind, HeadsUpTone } from '#shared/utils/headsup'
import { buildHeadsUps, createHeadsUpFormat } from '#shared/utils/headsup'

/**
 * Plain-language notes drawn from the forecast: what to bring, what is about to change, what to
 * look up for. Kept visually apart from the official alerts above: these are this site's reading
 * of the numbers, not warnings from a weather service.
 */
const props = defineProps<{
  bundle: WeatherBundle
  /** Active official alerts; anything they already say is not repeated here. */
  alerts: WeatherAlert[]
  timezone: string
  now: number
}>()

/** Shown without asking. The point is a glance, not a feed. */
const VISIBLE = 3

const settings = useSettingsStore()
const expanded = ref(false)

const items = computed(() => buildHeadsUps({
  forecast: props.bundle.forecast,
  current: resolveCurrent(props.bundle.forecast.current, props.bundle.observation.observation, props.now).conditions,
  airQuality: props.bundle.airQuality,
  alerts: props.alerts,
  sky: props.bundle.sky?.events ?? [],
  now: props.now
}, createHeadsUpFormat(settings.units, settings.clock, props.timezone)))

const shown = computed(() => expanded.value ? items.value : items.value.slice(0, VISIBLE))
const hidden = computed(() => items.value.length - VISIBLE)

// Icon names are written out here, not built at runtime, so the build can find and bundle them.
const ICONS: Record<HeadsUpKind, string> = {
  'rain': 'i-lucide-umbrella',
  'dry-window': 'i-lucide-cloud-sun',
  'snow': 'i-lucide-snowflake',
  'ice': 'i-lucide-cloud-hail',
  'storms': 'i-lucide-cloud-lightning',
  'temperature-drop': 'i-lucide-trending-down',
  'temperature-rise': 'i-lucide-trending-up',
  'tomorrow-change': 'i-lucide-calendar-days',
  'yesterday-change': 'i-lucide-thermometer',
  'freeze': 'i-lucide-thermometer-snowflake',
  'wind-chill': 'i-lucide-thermometer-snowflake',
  'heat': 'i-lucide-thermometer-sun',
  'wind': 'i-lucide-wind',
  'uv': 'i-lucide-sun',
  'fog': 'i-lucide-cloud-fog',
  'air-quality': 'i-lucide-leaf',
  'early-sunset': 'i-lucide-sunset',
  'nice-day': 'i-lucide-smile',
  'open-windows': 'i-lucide-app-window',
  'weekend': 'i-lucide-calendar-range',
  'big-change': 'i-lucide-calendar-days',
  'snow-ahead': 'i-lucide-cloud-snow',
  'lunar-eclipse': 'i-lucide-eclipse',
  'solar-eclipse': 'i-lucide-eclipse',
  'full-moon': 'i-lucide-moon',
  'meteor-shower': 'i-lucide-sparkles',
  'conjunction': 'i-lucide-orbit',
  'aurora': 'i-lucide-waves',
  'space-station': 'i-lucide-satellite'
}

const TONES: Record<HeadsUpTone, string> = {
  warning: 'bg-warning/15 text-warm',
  notice: 'bg-primary/10 text-primary',
  good: 'bg-observed-ground text-observed',
  sky: 'bg-elevated text-toned'
}
</script>

<template>
  <section
    v-if="items.length"
    aria-labelledby="heads-up-heading"
    class="rounded-2xl border border-default bg-default p-5 sm:px-7"
  >
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2
        id="heads-up-heading"
        class="font-display text-lg font-semibold text-highlighted"
      >
        Heads up
      </h2>
      <p class="text-xs text-muted">
        Read from the forecast. Not official alerts.
      </p>
    </div>

    <ul
      id="heads-up-list"
      class="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3"
    >
      <li
        v-for="item in shown"
        :key="item.kind"
        class="flex items-start gap-3"
      >
        <span
          class="flex size-9 shrink-0 items-center justify-center rounded-xl"
          :class="TONES[item.tone]"
        >
          <UIcon
            :name="ICONS[item.kind]"
            aria-hidden="true"
            class="size-5"
          />
        </span>
        <div class="min-w-0">
          <p class="leading-snug font-semibold text-pretty text-highlighted">
            {{ item.title }}
          </p>
          <p
            v-if="item.detail"
            class="mt-0.5 text-sm text-pretty text-muted"
          >
            {{ item.detail }}
          </p>
        </div>
      </li>
    </ul>

    <UButton
      v-if="hidden > 0"
      :label="expanded ? 'Show fewer' : `Show ${hidden} more`"
      :trailing-icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
      color="neutral"
      variant="link"
      size="sm"
      class="mt-3 -ms-2.5"
      :aria-expanded="expanded"
      aria-controls="heads-up-list"
      @click="expanded = !expanded"
    />
  </section>
</template>
