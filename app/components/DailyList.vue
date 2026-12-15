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
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      label="10 day"
      fill
    >
      <NuxtLink
        v-if="to"
        :to="to"
        class="tap text-meta text-accent transition-colors hover:text-accent-hover"
      >
        full forecast →
      </NuxtLink>
    </TuiHeader>

    <ul class="divide-y divide-line-soft border border-line bg-raised px-3.5 sm:px-5">
      <li
        v-for="day in days"
        :key="day.date"
        class="grid min-h-11 grid-cols-[4rem_2rem_2.75rem_2.25rem_minmax(2.5rem,1fr)_2.25rem] items-center gap-2 py-1.5 sm:gap-3"
      >
        <span class="leading-tight">
          <span class="block font-medium text-hi">{{ relativeDayLabel(midday(day), timezone, now) }}</span>
          <span class="block text-meta text-muted">{{ formatMonthDay(midday(day), timezone) }}</span>
        </span>
        <WeatherIcon
          :condition="day.condition"
          class="size-8"
        />
        <span
          class="text-end text-meta"
          :class="(day.precipitationProbabilityMax ?? 0) >= 20 ? 'text-accent' : 'text-faint'"
          :aria-label="`${format.percent(day.precipitationProbabilityMax)} chance of precipitation, ${conditionLabel(day.condition)}`"
        >{{ format.percent(day.precipitationProbabilityMax) }}</span>
        <span
          class="text-end text-muted"
          :aria-label="`Low ${format.temperature(day.temperatureMin)}`"
        >{{ format.temperature(day.temperatureMin) }}</span>
        <TemperatureRange
          :day="day"
          :extent="extent"
        />
        <span
          class="font-medium text-hi"
          :aria-label="`High ${format.temperature(day.temperatureMax)}`"
        >{{ format.temperature(day.temperatureMax) }}</span>
      </li>
    </ul>
  </section>
</template>
