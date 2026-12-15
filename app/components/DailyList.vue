<script setup lang="ts">
import type { DailyForecast } from '#shared/types/weather'
import { conditionLabel } from '#shared/utils/conditions'
import { temperatureExtent } from '#shared/utils/forecast'
import { formatMonthDay, relativeDayLabel } from '#shared/utils/time'

const props = defineProps<{
  days: DailyForecast[]
  timezone: string
  now: number
  /** Link to the full 10-day page. */
  to?: string
}>()

const format = useWeatherFormat()
const extent = computed(() => temperatureExtent(props.days))

/** Noon of the local day: safely inside the date whatever the UTC offset. */
function midday(day: DailyForecast): number {
  return new Date(day.time).getTime() + 12 * 3600 * 1000
}
</script>

<template>
  <section class="rounded-2xl border border-default bg-default p-5 sm:px-7">
    <div class="flex items-baseline justify-between gap-4">
      <h2 class="font-display text-lg font-semibold text-highlighted">
        10 Day
      </h2>
      <NuxtLink
        v-if="to"
        :to="to"
        class="text-sm font-medium text-primary underline-offset-2 hover:underline"
      >
        Full forecast
      </NuxtLink>
    </div>

    <ul class="mt-2 divide-y divide-default">
      <li
        v-for="day in days"
        :key="day.date"
        class="grid min-h-11 grid-cols-[3.75rem_2rem_3rem_2.25rem_minmax(2.5rem,1fr)_2.25rem] items-center gap-2 py-1.5 sm:gap-3"
      >
        <span class="leading-tight">
          <span class="block font-semibold text-highlighted">{{ relativeDayLabel(midday(day), timezone, now) }}</span>
          <span class="block text-xs text-muted">{{ formatMonthDay(midday(day), timezone) }}</span>
        </span>
        <WeatherIcon
          :condition="day.condition"
          class="size-8"
        />
        <span
          class="text-xs font-semibold tabular-nums"
          :class="(day.precipitationProbabilityMax ?? 0) >= 20 ? 'text-cool' : 'text-dimmed'"
          :aria-label="`${format.percent(day.precipitationProbabilityMax)} chance of precipitation, ${conditionLabel(day.condition)}`"
        >{{ format.percent(day.precipitationProbabilityMax) }}</span>
        <span
          class="text-end text-muted tabular-nums"
          :aria-label="`Low ${format.temperature(day.temperatureMin)}`"
        >{{ format.temperature(day.temperatureMin) }}</span>
        <TemperatureRange
          :day="day"
          :extent="extent"
        />
        <span
          class="font-semibold text-highlighted tabular-nums"
          :aria-label="`High ${format.temperature(day.temperatureMax)}`"
        >{{ format.temperature(day.temperatureMax) }}</span>
      </li>
    </ul>
  </section>
</template>
