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
  <div
    class="h-1.5 rounded-full bg-accented"
    aria-hidden="true"
  >
    <div
      v-if="bar"
      class="h-1.5 min-w-1.5 rounded-full bg-temperature-range"
      :style="{ marginLeft: `${bar.offset}%`, width: `${bar.width}%` }"
    />
  </div>
</template>
