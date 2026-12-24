<script setup lang="ts">
import type { DailyForecast } from '#shared/types/weather'
import { rainAmount } from '#shared/utils/precipitation'
import { formatDuration, uvCategory } from '#shared/utils/units'

const props = defineProps<{
  day: DailyForecast
  timezone: string
}>()

const format = useWeatherFormat()
const uv = computed(() => uvCategory(props.day.uvIndexMax))
</script>

<template>
  <!-- Everything the forecast holds for one day beyond its row. The columns follow the width of
       the place it is put in, not the screen: the list on Today is half the width of the 10-day
       page on a desktop. -->
  <div class="@container">
    <dl class="grid grid-cols-2 gap-x-6 gap-y-3 @xl:grid-cols-3 @4xl:grid-cols-6">
      <div>
        <dt class="tui-label">
          Feels like
        </dt>
        <dd class="text-hi">
          {{ format.temperature(day.apparentTemperatureMax) }} / {{ format.temperature(day.apparentTemperatureMin) }}
        </dd>
      </div>
      <div>
        <dt class="tui-label">
          Precipitation
        </dt>
        <dd class="text-hi">
          {{ format.rainAndSnow(rainAmount({ precipitation: day.precipitationSum, rain: day.rainSum, snowfall: day.snowfallSum }), day.snowfallSum) }}
        </dd>
      </div>
      <div>
        <dt class="tui-label">
          Wind
        </dt>
        <dd class="text-hi">
          {{ format.wind(day.windSpeedMax) }} {{ format.direction(day.windDirectionDominant) }}
          <span
            v-if="day.windGustMax !== null"
            class="text-muted"
          >· gusts {{ format.wind(day.windGustMax, false) }}</span>
        </dd>
      </div>
      <div>
        <dt class="tui-label">
          UV index
        </dt>
        <dd class="text-hi">
          {{ day.uvIndexMax === null ? '—' : Math.round(day.uvIndexMax) }}
          <span
            v-if="uv"
            class="text-muted"
          >{{ uv.label }}</span>
        </dd>
      </div>
      <div>
        <dt class="tui-label">
          Sunrise / sunset
        </dt>
        <dd class="text-hi">
          {{ day.sunrise ? format.time(day.sunrise, timezone) : '—' }} / {{ day.sunset ? format.time(day.sunset, timezone) : '—' }}
        </dd>
      </div>
      <div>
        <dt class="tui-label">
          Daylight
        </dt>
        <dd class="text-hi">
          {{ formatDuration(day.daylightDuration) }}
        </dd>
      </div>
    </dl>
  </div>
</template>
