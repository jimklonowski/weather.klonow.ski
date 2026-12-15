<script setup lang="ts">
import type { HourlyForecast } from '#shared/types/weather'

defineProps<{
  hours: HourlyForecast[]
  timezone: string
  /** Link to the full hourly page. */
  to?: string
}>()

const format = useWeatherFormat()
</script>

<template>
  <section class="rounded-2xl border border-default bg-default p-5 sm:px-7">
    <div class="flex items-baseline justify-between gap-4">
      <h2 class="font-display text-lg font-semibold text-highlighted">
        Hourly
      </h2>
      <NuxtLink
        v-if="to"
        :to="to"
        class="text-sm font-medium text-primary underline-offset-2 hover:underline"
      >
        All hours
      </NuxtLink>
    </div>

    <ol
      v-if="hours.length"
      class="-mx-2 mt-3 flex overflow-x-auto pb-1"
      tabindex="0"
      aria-label="Hourly forecast"
    >
      <li
        v-for="(hour, index) in hours"
        :key="hour.time"
        class="flex min-w-16 flex-1 flex-col items-center gap-1.5 px-2 py-1"
      >
        <span class="text-xs text-muted">{{ index === 0 ? 'Now' : format.hour(hour.time, timezone) }}</span>
        <WeatherIcon
          :condition="hour.condition"
          :is-day="hour.isDay"
          class="size-9"
        />
        <span class="font-display text-lg font-semibold text-highlighted tabular-nums">{{ format.temperature(hour.temperature) }}</span>
        <span
          class="flex items-center gap-0.5 text-xs font-semibold tabular-nums"
          :class="(hour.precipitationProbability ?? 0) >= 20 ? 'text-cool' : 'text-dimmed'"
        >
          <UIcon
            name="i-lucide-droplet"
            class="size-3"
          />
          {{ format.percent(hour.precipitationProbability) }}
        </span>
      </li>
    </ol>
    <p
      v-else
      class="mt-3 text-sm text-muted"
    >
      Hourly data is not available for this location right now.
    </p>
  </section>
</template>
