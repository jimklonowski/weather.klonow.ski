<script setup lang="ts">
import type { AirQuality } from '#shared/types/weather'
import type { AirQualityStep } from '#shared/utils/airQuality'
import { airQualityOutlook, US_AQI_BAND_LABELS } from '#shared/utils/airQuality'
import { localHour } from '#shared/utils/time'
import { formatConcentration, usAqiCategory } from '#shared/utils/units'

/**
 * What the air quality tile leaves out: the index hour by hour for the next day, and the
 * pollutants it is worked out from.
 */
const props = defineProps<{
  airQuality: AirQuality
  timezone: string
  now: number
}>()

const format = useWeatherFormat()

const outlook = computed(() => airQualityOutlook(props.airQuality.hourly, props.now))
const hour = (value: number) => format.hour(value, props.timezone)

const title = computed(() => {
  const o = outlook.value
  if (!o) return ''
  const worst = usAqiCategory(o.peak.usAqi)!.label
  if (worst === usAqiCategory(o.low)!.label) return `${worst} for the next ${o.steps.length} hours`
  return `${worst} at its worst, around ${hour(o.peak.time)}`
})

const detail = computed(() => {
  const o = outlook.value
  if (!o) return ''
  const low = Math.round(o.low)
  const peak = Math.round(o.peak.usAqi)
  if (low === peak) return `US AQI steady at ${peak}.`
  // The title already gives the hour of the peak when the category changes along the way.
  return usAqiCategory(o.peak.usAqi)!.label === usAqiCategory(o.low)!.label
    ? `US AQI from ${low} to ${peak}, highest around ${hour(o.peak.time)}.`
    : `US AQI from ${low} to ${peak} over the next ${o.steps.length} hours.`
})

/** The categories on the scale, top one first, as the axis lists them. */
const bands = computed(() => US_AQI_BAND_LABELS.slice(0, outlook.value?.bands ?? 0).reverse())

/** A label under the first bar and under every sixth hour of the day. */
function axisLabel(step: AirQualityStep, index: number): string | null {
  if (index === 0) return 'Now'
  // An hour mark right after "Now" would run into it.
  if (index < 3 || localHour(step.time, props.timezone) % 6 !== 0) return null
  return hour(step.time)
}

function describe(step: AirQualityStep): string {
  if (step.usAqi === null) return `${hour(step.time)}: no value`
  return `${hour(step.time)}: US AQI ${Math.round(step.usAqi)}, ${usAqiCategory(step.usAqi)!.label.toLowerCase()}`
}

const pollutants = computed(() => [
  { label: 'PM2.5', name: 'Fine particles', value: props.airQuality.pm25 },
  { label: 'PM10', name: 'Coarse particles', value: props.airQuality.pm10 },
  { label: 'Ozone', name: 'Ozone', value: props.airQuality.ozone },
  { label: 'NO₂', name: 'Nitrogen dioxide', value: props.airQuality.nitrogenDioxide },
  { label: 'SO₂', name: 'Sulphur dioxide', value: props.airQuality.sulphurDioxide },
  { label: 'CO', name: 'Carbon monoxide', value: props.airQuality.carbonMonoxide }
])
</script>

<template>
  <div class="@container">
    <template v-if="outlook">
      <p class="font-medium text-hi">
        {{ title }}
      </p>
      <p class="text-small text-muted">
        {{ detail }}
      </p>

      <!-- The bars are a picture of the sentence above; each one also says its own figures. Every
           category has the same height, so the lines between them are where one turns into the next. -->
      <div class="mt-4 flex gap-3 pb-5">
        <div
          aria-hidden="true"
          class="flex h-24 flex-col text-micro text-faint"
        >
          <span
            v-for="band in bands"
            :key="band"
            class="flex flex-1 items-center"
          >{{ band }}</span>
        </div>
        <div class="relative flex-1">
          <div
            v-for="line in outlook.bands - 1"
            :key="line"
            aria-hidden="true"
            class="absolute inset-x-0 border-t border-line-soft"
            :style="{ top: `${line / outlook.bands * 100}%` }"
          />
          <ol
            class="relative flex h-24 items-end gap-px border-b border-line sm:gap-1"
            aria-label="US air quality index, hour by hour"
          >
            <li
              v-for="(step, index) in outlook.steps"
              :key="step.time"
              class="relative flex h-full flex-1 items-end"
              :title="describe(step)"
            >
              <span class="sr-only">{{ describe(step) }}</span>
              <span
                aria-hidden="true"
                class="block w-full bg-accent"
                :style="{ height: `${Math.round(step.level * 100)}%` }"
              />
              <span
                v-if="axisLabel(step, index)"
                aria-hidden="true"
                class="absolute top-full left-0 mt-1.5 text-micro whitespace-nowrap"
                :class="index === 0 ? 'text-accent' : 'text-faint'"
              >{{ axisLabel(step, index) }}</span>
            </li>
          </ol>
        </div>
      </div>
    </template>

    <dl
      class="grid grid-cols-2 gap-x-6 gap-y-3 @xl:grid-cols-3 @4xl:grid-cols-6"
      :class="{ 'mt-2': outlook }"
    >
      <div
        v-for="pollutant in pollutants"
        :key="pollutant.label"
      >
        <dt
          class="tui-label"
          :title="pollutant.name"
        >
          <span aria-hidden="true">{{ pollutant.label }}</span>
          <span class="sr-only">{{ pollutant.name }}</span>
        </dt>
        <dd class="text-hi">
          {{ formatConcentration(pollutant.value) }}
          <span
            v-if="pollutant.value !== null"
            class="text-muted"
          >µg/m³</span>
        </dd>
      </div>
    </dl>

    <p class="mt-4 text-meta text-muted">
      From an air quality model, not a monitor near you. The pollutants are what the air holds now.
    </p>
  </div>
</template>
