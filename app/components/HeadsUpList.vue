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

// The icon box per tone. A caution is the theme's warn; something about to change is the accent;
// good news is the bright ink on the lit surface; a sky event is the quiet one.
const TONES: Record<HeadsUpTone, string> = {
  warning: 'border-warn/40 bg-warn/10 text-warn',
  notice: 'border-line-accent bg-accent-bg text-accent',
  good: 'border-line-accent bg-nav-active text-hi',
  sky: 'border-line bg-inset text-muted'
}
</script>

<template>
  <section
    v-if="items.length"
    aria-labelledby="heads-up-heading"
    class="flex flex-col gap-2.5"
  >
    <TuiHeader
      id="heads-up-heading"
      as="h2"
      label="Heads up"
      fill
    >
      <span class="text-meta text-faint"><span class="hidden sm:inline">read from the forecast · </span>not official alerts</span>
    </TuiHeader>

    <div class="border border-line bg-raised p-4 sm:px-5">
      <ul
        id="heads-up-list"
        class="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <li
          v-for="item in shown"
          :key="item.kind"
          class="flex items-start gap-3"
        >
          <span
            class="flex size-8 shrink-0 items-center justify-center border"
            :class="TONES[item.tone]"
          >
            <UIcon
              :name="ICONS[item.kind]"
              aria-hidden="true"
              class="size-4"
            />
          </span>
          <div class="min-w-0">
            <p class="leading-snug font-medium text-pretty text-hi">
              {{ item.title }}
            </p>
            <p
              v-if="item.detail"
              class="mt-0.5 text-small text-pretty text-muted"
            >
              {{ item.detail }}
            </p>
          </div>
        </li>
      </ul>

      <button
        v-if="hidden > 0"
        type="button"
        class="tui-btn mt-4"
        :aria-expanded="expanded"
        aria-controls="heads-up-list"
        @click="expanded = !expanded"
      >
        {{ expanded ? 'Show fewer' : `Show ${hidden} more` }}
        <span aria-hidden="true">{{ expanded ? '▴' : '▾' }}</span>
      </button>
    </div>
  </section>
</template>
