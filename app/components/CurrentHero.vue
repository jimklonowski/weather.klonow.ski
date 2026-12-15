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
</script>

<template>
  <section
    aria-label="Current conditions"
    class="flex flex-wrap items-end gap-x-12 gap-y-6 rounded-2xl border border-default bg-default p-5 sm:p-7"
  >
    <div class="min-w-0 flex-1 basis-96 space-y-4">
      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
        <span
          v-if="resolved.observation"
          class="rounded-full bg-observed-ground px-2.5 py-0.5 text-xs font-semibold text-observed"
        >Observed</span>
        <UTooltip
          v-else
          text="No recent station report nearby. These values come from the forecast model."
        >
          <span
            class="cursor-help rounded-full bg-elevated px-2.5 py-0.5 text-xs font-semibold text-toned"
            tabindex="0"
          >Model estimate</span>
        </UTooltip>
        <span v-if="resolved.observation">
          {{ resolved.observation.station.name }} ({{ resolved.observation.station.id }}) · {{ asOf }}
        </span>
        <span v-else>{{ current.source.name }} · {{ asOf }}</span>
      </div>

      <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
        <WeatherIcon
          :condition="current.condition"
          :is-day="current.isDay"
          animated
          decorative
          class="size-24 sm:size-28"
        />
        <p class="font-display text-8xl leading-none font-medium tracking-tighter text-highlighted tabular-nums sm:text-9xl">
          {{ format.temperature(current.temperature) }}
        </p>
        <div class="space-y-1">
          <p class="text-xl font-semibold text-highlighted">
            {{ conditionLabel(current.condition, current.isDay) }}
          </p>
          <p class="text-muted">
            Feels like <span class="font-semibold text-default">{{ format.temperature(current.apparentTemperature) }}</span>
          </p>
          <p
            v-if="today"
            class="text-muted"
          >
            High <span class="font-semibold text-warm">{{ format.temperature(today.temperatureMax) }}</span>
            · Low <span class="font-semibold text-cool">{{ format.temperature(today.temperatureMin) }}</span>
          </p>
        </div>
      </div>
    </div>

    <div
      v-if="outlook"
      class="min-w-0 flex-1 basis-72 space-y-1.5 rounded-xl bg-muted p-4"
    >
      <h2 class="text-xs font-semibold tracking-wide text-muted uppercase">
        Today · Forecast
      </h2>
      <p class="text-pretty text-default">
        {{ outlook }}
      </p>
    </div>
  </section>
</template>
