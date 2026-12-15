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
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      label="Hourly"
      fill
    >
      <NuxtLink
        v-if="to"
        :to="to"
        class="tap text-meta text-accent transition-colors hover:text-accent-hover"
      >
        all hours →
      </NuxtLink>
    </TuiHeader>

    <ol
      v-if="hours.length"
      class="flex divide-x divide-line-soft overflow-x-auto border border-line bg-raised"
      tabindex="0"
      aria-label="Hourly forecast"
    >
      <li
        v-for="(hour, index) in hours"
        :key="hour.time"
        class="flex min-w-16 flex-1 flex-col items-center gap-1 px-2 py-3"
        :class="{ 'bg-nav-active': index === 0 }"
      >
        <span
          class="text-meta whitespace-nowrap"
          :class="index === 0 ? 'font-medium tracking-[0.14em] text-accent uppercase' : 'text-muted'"
        >{{ index === 0 ? 'Now' : format.hour(hour.time, timezone) }}</span>
        <WeatherIcon
          :condition="hour.condition"
          :is-day="hour.isDay"
          class="size-8"
        />
        <span class="num-display text-stat leading-tight">{{ format.temperature(hour.temperature) }}</span>
        <span
          class="flex items-center gap-0.5 text-meta"
          :class="(hour.precipitationProbability ?? 0) >= 20 ? 'text-accent' : 'text-faint'"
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
      class="border border-dashed border-line-input p-4 text-small text-muted"
    >
      Hourly data is not available for this location right now.
    </p>
  </section>
</template>
