<script setup lang="ts">
import type { WeatherBundle } from '#shared/types/api'
import { formatRelativeTime, timeZoneAbbreviation } from '#shared/utils/time'

const props = defineProps<{
  bundle: WeatherBundle
  timezone: string
  now: number
}>()

const format = useWeatherFormat()

function stamp(iso: string): string {
  return `${format.time(iso, props.timezone)} ${timeZoneAbbreviation(iso, props.timezone)} (${formatRelativeTime(iso, props.now)})`
}

const observation = computed(() => props.bundle.observation.observation)
</script>

<template>
  <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
    <UIcon
      name="i-lucide-refresh-cw"
      class="size-3.5"
    />
    <span>
      Forecast from
      <a
        :href="bundle.forecast.source.url"
        target="_blank"
        rel="noopener"
        class="font-medium underline-offset-2 hover:underline"
      >{{ bundle.forecast.source.name }}</a>,
      updated {{ stamp(bundle.forecast.fetchedAt) }}
    </span>
    <span v-if="observation">
      · Observation from
      <a
        :href="observation.source.url"
        target="_blank"
        rel="noopener"
        class="font-medium underline-offset-2 hover:underline"
      >{{ observation.source.name }}</a>,
      station {{ observation.station.id }}, {{ stamp(observation.time) }}
    </span>
    <span v-if="!bundle.alerts.supported">
      · Official alerts are shown for US locations only
    </span>
  </p>
</template>
