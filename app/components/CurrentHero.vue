<script setup lang="ts">
import type { WeatherBundle } from '#shared/types/api'
import { conditionLabel } from '#shared/utils/conditions'
import { findToday, resolveCurrent } from '#shared/utils/forecast'
import { formatRelativeTime, timeZoneAbbreviation } from '#shared/utils/time'

const props = defineProps<{
  bundle: WeatherBundle
  timezone: string
  now: number
}>()

const format = useWeatherFormat()

const resolved = computed(() => resolveCurrent(props.bundle.forecast.current, props.bundle.observation.observation, props.now))
const current = computed(() => resolved.value.conditions)
const today = computed(() => findToday(props.bundle.forecast.daily, props.now, props.timezone))

const asOf = computed(() => {
  const time = current.value.time
  return `${format.time(time, props.timezone)} ${timeZoneAbbreviation(time, props.timezone)} · ${formatRelativeTime(time, props.now)}`
})

/** A plain-language line for the rest of today, built only from forecast values. */
const outlook = computed(() => {
  const day = today.value
  if (!day) return null
  const parts: string[] = [`${conditionLabel(day.condition)}.`]
  if (day.temperatureMax !== null && day.temperatureMin !== null) {
    parts.push(`High ${format.temperature(day.temperatureMax)}, low ${format.temperature(day.temperatureMin)}.`)
  }
  const chance = day.precipitationProbabilityMax
  if (chance !== null && chance >= 20) {
    const snow = day.snowfallSum ?? 0
    const rain = day.precipitationSum ?? 0
    if (snow > 0) parts.push(`${format.percent(chance)} chance of snow, about ${format.snowfall(snow)}.`)
    else if (rain > 0) parts.push(`${format.percent(chance)} chance of precipitation, about ${format.precipitation(rain)}.`)
    else parts.push(`${format.percent(chance)} chance of precipitation.`)
  }
  if (day.windGustMax !== null && day.windGustMax >= 50) {
    parts.push(`Gusts up to ${format.wind(day.windGustMax)}.`)
  }
  return parts.join(' ')
})

// The two provenance tags: a measurement wears the accent, a model value does not.
const TAG = 'inline-flex shrink-0 items-center gap-1.5 border px-1.5 py-0.5 text-micro font-medium tracking-[0.14em] uppercase'
</script>

<template>
  <section
    aria-label="Current conditions"
    class="flex flex-col gap-2.5"
  >
    <TuiHeader
      label="Now"
      fill
    />
    <!-- Two cells ruled by a 1px line: the grid's own background shows through the gap. -->
    <div
      class="grid gap-px border border-line bg-line"
      :class="{ 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]': outlook }"
    >
      <div class="flex flex-col gap-4 bg-raised p-4 sm:p-5">
        <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-small text-muted">
          <span
            v-if="resolved.observation"
            :class="[TAG, 'border-line-accent bg-accent-bg text-accent']"
          >
            <span class="glow-dot size-1.5 rounded-full bg-accent" />
            Observed
          </span>
          <UTooltip
            v-else
            text="No recent station report nearby. These values come from the forecast model."
          >
            <span
              :class="[TAG, 'cursor-help border-line-input text-dim']"
              tabindex="0"
            >Model estimate</span>
          </UTooltip>
          <span v-if="resolved.observation">
            {{ resolved.observation.station.name }} ({{ resolved.observation.station.id }}) · {{ asOf }}
          </span>
          <span v-else>{{ current.source.name }} · {{ asOf }}</span>
        </div>

        <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
          <WeatherIcon
            :condition="current.condition"
            :is-day="current.isDay"
            animated
            decorative
            class="size-16 sm:size-20"
          />
          <p class="num-display text-giant leading-none">
            {{ format.temperature(current.temperature) }}
          </p>
          <div class="flex flex-col gap-0.5">
            <p class="num-display text-head leading-tight">
              {{ conditionLabel(current.condition, current.isDay) }}
            </p>
            <p class="text-small text-muted">
              Feels like <span class="text-hi">{{ format.temperature(current.apparentTemperature) }}</span>
            </p>
            <p
              v-if="today"
              class="text-small text-muted"
            >
              High <span class="text-warn">{{ format.temperature(today.temperatureMax) }}</span>
              · Low <span class="text-accent">{{ format.temperature(today.temperatureMin) }}</span>
            </p>
          </div>
        </div>
      </div>

      <div
        v-if="outlook"
        class="flex flex-col gap-2 bg-raised p-4 sm:p-5"
      >
        <h2 class="tui-label">
          Today · Forecast
        </h2>
        <p class="text-pretty text-body">
          {{ outlook }}
        </p>
      </div>
    </div>
  </section>
</template>
