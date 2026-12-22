<script setup lang="ts">
import type { ConditionCode, HourlyForecast } from '#shared/types/weather'
import type { PrecipitationEvent, PrecipitationEventKind } from '#shared/utils/precipitation'
import { precipitationEvents } from '#shared/utils/precipitation'
import { formatMonthDay, formatWeekday, localDateKey, relativeDayLabel } from '#shared/utils/time'

/**
 * The spells of rain and snow the hourly forecast sees coming, each with when it falls and what
 * it adds up to: the "how much, and by when" that a row of daily percentages does not answer.
 */
const props = defineProps<{
  hourly: HourlyForecast[]
  timezone: string
  now: number
  /** Path of the hourly page; each spell links to its first day there. */
  to: string
}>()

const format = useWeatherFormat()

/** More than this many and the list stops being a summary. */
const MAX_EVENTS = 8

const events = computed(() => precipitationEvents(props.hourly, props.now).slice(0, MAX_EVENTS))

const KIND: Record<PrecipitationEventKind, { label: string, icon: ConditionCode }> = {
  rain: { label: 'Rain', icon: 'rain' },
  snow: { label: 'Snow', icon: 'snow' },
  mix: { label: 'Rain and snow', icon: 'sleet' },
  ice: { label: 'Freezing rain or sleet', icon: 'freezing-rain' },
  storm: { label: 'Thunderstorms', icon: 'thunderstorm' }
}

/** "Today", "Tomorrow", or "Thu Dec 24": a bare weekday would be ambiguous a week out. */
function day(time: number): string {
  const label = relativeDayLabel(time, props.timezone, props.now, 'long')
  return label === 'Today' || label === 'Tomorrow'
    ? label
    : `${formatWeekday(time, props.timezone)} ${formatMonthDay(time, props.timezone)}`
}

const dayAndHour = (time: number) => `${day(time)}, ${format.hour(time, props.timezone)}`

/** The day an event begins on, or today for one already under way. */
function firstDay(event: PrecipitationEvent): string {
  return localDateKey(event.ongoing ? props.now : event.start, props.timezone)
}

function when(event: PrecipitationEvent): string {
  const from = event.ongoing ? 'Now' : dayAndHour(event.start)
  if (event.open) return `${from} onward, past the end of the forecast`
  // An end at midnight still belongs to the day before it.
  const sameDay = firstDay(event) === localDateKey(event.end - 1, props.timezone)
  return `${from} – ${sameDay ? format.hour(event.end, props.timezone) : dayAndHour(event.end)}`
}

/** The amount in the terms of the event: depth for snow, liquid for rain, both (named) for a mix. */
function amount(event: PrecipitationEvent): string {
  if (event.kind === 'snow') return format.snowfall(event.snowfall)
  if (event.kind === 'rain' || event.kind === 'storm') return format.precipitation(event.rain)
  return format.rainAndSnow(event.rain, event.snowfall)
}
</script>

<template>
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      label="Rain and snow ahead"
      fill
    >
      <!-- The heading needs the room on a phone. -->
      <span class="text-meta text-faint"><span class="max-sm:hidden">likely spells · amounts are </span>model estimates</span>
    </TuiHeader>

    <ul
      v-if="events.length"
      class="divide-y divide-line-soft border border-line bg-raised"
    >
      <li
        v-for="event in events"
        :key="event.start"
      >
        <NuxtLink
          :to="{ path: to, hash: `#d-${firstDay(event)}` }"
          class="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3.5 py-2.5 transition-colors hover:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:px-5"
        >
          <WeatherIcon
            :condition="KIND[event.kind].icon"
            decorative
            class="row-span-2 size-8"
          />
          <span class="font-medium text-hi">{{ KIND[event.kind].label }}</span>
          <span class="text-end text-hi">{{ event.open ? 'at least ' : '' }}{{ amount(event) }}</span>
          <span class="text-meta text-muted">{{ when(event) }}</span>
          <span
            v-if="event.probability !== null"
            class="text-end text-meta text-accent"
          >{{ format.percent(event.probability) }} chance</span>
        </NuxtLink>
      </li>
    </ul>
    <p
      v-else
      class="border border-dashed border-line-input p-4 text-small text-muted"
    >
      No rain or snow looks likely in the days this forecast covers.
    </p>
  </section>
</template>
