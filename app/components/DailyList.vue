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
  /** Link to the hourly page; an open day links to its own hours there. */
  hourlyTo?: string
}>()

const format = useWeatherFormat()
const panelId = useId()
const extent = computed(() => temperatureExtent(props.days))

/** The day whose detail is open under its row. One at a time, as in the hourly strip. */
const selected = ref<string | null>(null)

function toggle(date: string) {
  selected.value = selected.value === date ? null : date
}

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

    <ul class="divide-y divide-line-soft border border-line bg-raised">
      <li
        v-for="day in days"
        :key="day.date"
      >
        <!-- No room for the marker on a phone: the six columns already fill 320px. -->
        <button
          type="button"
          class="grid min-h-11 w-full cursor-pointer grid-cols-[4rem_2rem_2.75rem_2.25rem_minmax(2.5rem,1fr)_2.25rem] items-center gap-2 px-3.5 py-1.5 text-start transition-colors hover:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:grid-cols-[4rem_2rem_2.75rem_2.25rem_minmax(2.5rem,1fr)_2.25rem_1rem] sm:gap-3 sm:px-5"
          :class="{ 'bg-row-hover': selected === day.date }"
          :aria-expanded="selected === day.date"
          :aria-controls="selected === day.date ? panelId : undefined"
          @click="toggle(day.date)"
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
          <span
            aria-hidden="true"
            class="hidden text-center sm:inline"
            :class="selected === day.date ? 'text-accent' : 'text-muted'"
          >{{ selected === day.date ? '▾' : '▸' }}</span>
        </button>

        <div
          v-if="selected === day.date"
          :id="panelId"
          class="border-t border-line-soft bg-inset px-3.5 py-4 sm:px-5"
        >
          <p class="mb-3 text-body">
            {{ conditionLabel(day.condition) }}
          </p>
          <DayDetail
            :day="day"
            :timezone="timezone"
          />
          <NuxtLink
            v-if="hourlyTo"
            :to="{ path: hourlyTo, hash: `#d-${day.date}` }"
            class="tap mt-4 inline-block text-meta text-accent transition-colors hover:text-accent-hover"
          >
            hour by hour →
          </NuxtLink>
        </div>
      </li>
    </ul>
  </section>
</template>
