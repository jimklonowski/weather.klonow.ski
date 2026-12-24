<script setup lang="ts">
import type { WeatherBundle } from '#shared/types/api'
import type { ConditionField } from '#shared/utils/forecast'
import { findToday, pressureTrend, resolveCurrent } from '#shared/utils/forecast'
import { formatDuration, usAqiCategory, uvCategory } from '#shared/utils/units'

const props = defineProps<{
  bundle: WeatherBundle
  timezone: string
  now: number
}>()

const format = useWeatherFormat()

const resolved = computed(() => resolveCurrent(props.bundle.forecast.current, props.bundle.observation.observation, props.now))
const current = computed(() => resolved.value.conditions)
const today = computed(() => findToday(props.bundle.forecast.daily, props.now, props.timezone))
const trend = computed(() => pressureTrend(props.bundle.forecast.hourly, props.now))
const uv = computed(() => uvCategory(current.value.uvIndex))
const aqi = computed(() => usAqiCategory(props.bundle.airQuality?.usAqi))

/** The panel the air quality tile opens: the day's index and the pollutants behind it. */
const airPanelId = useId()
const airOpen = ref(false)

function estimated(...fields: ConditionField[]): boolean {
  return fields.some(field => resolved.value.estimated.includes(field))
}

const TREND_LABEL = { rising: 'Rising', falling: 'Falling', steady: 'Steady' } as const
const TREND_ICON = { rising: 'i-lucide-trending-up', falling: 'i-lucide-trending-down', steady: 'i-lucide-minus' } as const
</script>

<template>
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      label="Right now"
      fill
    />
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 2xl:grid-cols-4">
      <MetricTile
        label="Wind"
        icon="i-lucide-wind"
        :estimated="estimated('windSpeed')"
      >
        {{ format.wind(current.windSpeed, false) }}
        <span class="font-mono text-label text-muted">{{ format.labels.value.wind }} {{ format.direction(current.windDirection) }}</span>
        <template #detail>
          <span v-if="current.windGust !== null">Gusts {{ format.wind(current.windGust) }}</span>
          <span v-else-if="today?.windGustMax != null">Gusts up to {{ format.wind(today.windGustMax) }} today</span>
        </template>
      </MetricTile>

      <MetricTile
        label="Humidity"
        icon="i-lucide-droplets"
        :estimated="estimated('humidity')"
      >
        {{ format.percent(current.humidity) }}
        <template #detail>
          Dew point {{ format.temperature(current.dewPoint) }}
        </template>
      </MetricTile>

      <MetricTile
        label="Precip"
        icon="i-lucide-cloud-rain"
        :estimated="estimated('precipitation')"
      >
        {{ format.precipitation(current.precipitation, false) }}
        <span class="font-mono text-label text-muted">{{ format.labels.value.precipitation }} last hour</span>
        <template #detail>
          <span v-if="today">{{ format.precipitation(today.precipitationSum) }} expected today</span>
        </template>
      </MetricTile>

      <MetricTile
        label="Visibility"
        icon="i-lucide-eye"
        :estimated="estimated('visibility')"
      >
        {{ format.distance(current.visibility, false) }}
        <span class="font-mono text-label text-muted">{{ format.labels.value.distance }}</span>
        <template #detail>
          <span v-if="current.cloudCover !== null">Cloud cover {{ format.percent(current.cloudCover) }}</span>
        </template>
      </MetricTile>

      <MetricTile
        label="Pressure"
        icon="i-lucide-gauge"
        :estimated="estimated('pressure')"
      >
        {{ format.pressure(current.pressure, false) }}
        <span class="font-mono text-label text-muted">{{ format.labels.value.pressure }}</span>
        <template #detail>
          <span
            v-if="trend"
            class="inline-flex items-center gap-1"
          >
            <UIcon
              :name="TREND_ICON[trend]"
              class="size-4"
            />
            {{ TREND_LABEL[trend] }}
          </span>
        </template>
      </MetricTile>

      <MetricTile
        label="UV index"
        icon="i-lucide-sun"
        :estimated="estimated('uvIndex')"
      >
        {{ current.uvIndex === null ? '—' : Math.round(current.uvIndex) }}
        <span
          v-if="uv"
          class="font-mono text-label text-muted"
        >{{ uv.label }}</span>
        <template #detail>
          <span v-if="today?.uvIndexMax != null">Peak {{ Math.round(today.uvIndexMax) }} today</span>
        </template>
      </MetricTile>

      <MetricTile
        label="Sun"
        icon="i-lucide-sunset"
      >
        <template v-if="today?.sunset">
          {{ format.time(today.sunset, timezone) }}
          <span class="font-mono text-label text-muted">sunset</span>
        </template>
        <template v-else>
          —
        </template>
        <template #detail>
          <span v-if="today?.sunrise">Sunrise {{ format.time(today.sunrise, timezone) }}</span>
          <span v-if="today?.daylightDuration != null"> · {{ formatDuration(today.daylightDuration) }} of daylight</span>
        </template>
      </MetricTile>

      <MetricTile
        label="Air quality"
        icon="i-lucide-leaf"
        :expandable="Boolean(bundle.airQuality)"
        :expanded="airOpen"
        :controls="airOpen ? airPanelId : undefined"
        @toggle="airOpen = !airOpen"
      >
        {{ bundle.airQuality?.usAqi ?? '—' }}
        <span
          v-if="aqi"
          class="font-mono text-label text-muted"
        >{{ aqi.label }}</span>
        <template #detail>
          <span v-if="bundle.airQuality">US AQI · modeled, not measured</span>
          <span v-else>Not available right now</span>
        </template>
      </MetricTile>

      <!-- Under the tiles at their full width: the air quality tile is the last of them. -->
      <div
        v-if="airOpen && bundle.airQuality"
        :id="airPanelId"
        class="col-span-full border border-line-soft bg-inset px-3.5 py-4 sm:px-5"
      >
        <AirQualityDetail
          :air-quality="bundle.airQuality"
          :timezone="timezone"
          :now="now"
        />
      </div>
    </div>
  </section>
</template>
