<script setup lang="ts">
import type { HourlyForecast } from '#shared/types/weather'
import { uvCategory } from '#shared/utils/units'

const props = defineProps<{
  hour: HourlyForecast
}>()

const format = useWeatherFormat()
const uv = computed(() => uvCategory(props.hour.uvIndex))
</script>

<template>
  <!-- Everything the forecast holds for one hour. The hourly table and the strip on Today show only
       part of it, and a phone shows less still. -->
  <dl class="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
    <div>
      <dt class="tui-label">
        Feels like
      </dt>
      <dd class="text-hi">
        {{ format.temperature(hour.apparentTemperature) }}
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Precipitation
      </dt>
      <dd class="text-hi">
        {{ format.percent(hour.precipitationProbability) }}
        <span
          v-if="hour.precipitationProbability !== null"
          class="text-muted"
        >chance</span>
        <span
          v-if="(hour.precipitation ?? 0) > 0"
          class="text-muted"
        > · {{ format.precipitation(hour.precipitation) }}</span>
        <span
          v-if="(hour.snowfall ?? 0) > 0"
          class="text-muted"
        > · snow {{ format.snowfall(hour.snowfall) }}</span>
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Wind
      </dt>
      <dd class="text-hi">
        {{ format.wind(hour.windSpeed) }} {{ format.direction(hour.windDirection) }}
        <span
          v-if="hour.windGust !== null"
          class="text-muted"
        >· gusts {{ format.wind(hour.windGust, false) }}</span>
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Humidity
      </dt>
      <dd class="text-hi">
        {{ format.percent(hour.humidity) }}
        <span
          v-if="hour.dewPoint !== null"
          class="text-muted"
        >· dew point {{ format.temperature(hour.dewPoint) }}</span>
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Cloud cover
      </dt>
      <dd class="text-hi">
        {{ format.percent(hour.cloudCover) }}
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Visibility
      </dt>
      <dd class="text-hi">
        {{ format.distance(hour.visibility) }}
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        Pressure
      </dt>
      <dd class="text-hi">
        {{ format.pressure(hour.pressure) }}
      </dd>
    </div>
    <div>
      <dt class="tui-label">
        UV index
      </dt>
      <dd class="text-hi">
        {{ hour.uvIndex === null ? '—' : Math.round(hour.uvIndex) }}
        <span
          v-if="uv"
          class="text-muted"
        >{{ uv.label }}</span>
      </dd>
    </div>
  </dl>
</template>
