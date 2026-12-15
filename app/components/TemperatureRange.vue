<script setup lang="ts">
import type { DailyForecast } from '#shared/types/weather'
import type { TemperatureExtent } from '#shared/utils/forecast'
import { temperatureRangeBar } from '#shared/utils/forecast'

const props = defineProps<{
  day: Pick<DailyForecast, 'temperatureMin' | 'temperatureMax'>
  extent: TemperatureExtent | null
}>()

const bar = computed(() => temperatureRangeBar(props.day, props.extent))
</script>

<template>
  <!-- The day's low-to-high span inside the whole period's: the track is the theme's range band,
       the bar runs from the accent (cold) to warn (hot). -->
  <div
    class="h-1.5 bg-band-outer"
    aria-hidden="true"
  >
    <div
      v-if="bar"
      class="h-1.5 min-w-1.5 bg-linear-to-r from-accent to-warn"
      :style="{ marginLeft: `${bar.offset}%`, width: `${bar.width}%` }"
    />
  </div>
</template>
