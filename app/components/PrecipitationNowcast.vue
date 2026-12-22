<script setup lang="ts">
import type { MinutelyPrecipitation } from '#shared/types/weather'
import type { NowcastStep } from '#shared/utils/precipitation'
import { nowcast } from '#shared/utils/precipitation'
import { localMinute } from '#shared/utils/time'

/**
 * Rain and snow over the next three hours, in the 15-minute steps of a short-range model. Drawn
 * only when something is expected, and only where the forecast carries real 15-minute data.
 */
const props = defineProps<{
  minutely: MinutelyPrecipitation[]
  timezone: string
  now: number
  /** Link to the radar. */
  to?: string
}>()

const format = useWeatherFormat()

const cast = computed(() => nowcast(props.minutely, props.now))
const time = (value: number) => format.time(value, props.timezone)

const KIND = { rain: 'Rain', snow: 'Snow', mix: 'Rain and snow' } as const

const title = computed(() => {
  const c = cast.value
  if (!c) return ''
  const what = KIND[c.kind]
  if (c.starts !== null && c.stops !== null) return `${what} from about ${time(c.starts)} to ${time(c.stops)}`
  if (c.starts !== null) return `${what} starts around ${time(c.starts)}`
  if (c.stops !== null) return `${what} until about ${time(c.stops)}`
  return `${what} continues past ${time(c.steps[c.steps.length - 1]!.end)}`
})

/** "about 0.12 in", or "a trace" where the amount would round to nothing. */
function about(amount: string, of = ''): string {
  return amount === 'Trace' ? `a trace${of}` : `about ${amount}${of}`
}

const detail = computed(() => {
  const c = cast.value
  if (!c) return ''
  const rain = format.precipitation(c.rain)
  const snow = format.snowfall(c.snowfall)
  const amount = c.kind === 'snow'
    ? about(snow, ' of snow')
    : c.kind === 'mix' ? `${about(rain, ' of rain')} and ${about(snow, ' of snow')}` : about(rain)
  // By when it ends, or by the end of the chart if it is still falling then.
  const by = `${amount.charAt(0).toUpperCase()}${amount.slice(1)} by ${time(c.stops ?? c.steps[c.steps.length - 1]!.end)}.`

  // The peak is worth naming only when the rate changes along the way.
  const wet = c.steps.filter(step => step.kind !== null)
  const varies = wet.some(step => step.level < c.peak.level)
  return varies ? `${by} Heaviest around ${time(c.peak.start)}.` : by
})

const hasBoth = computed(() => {
  const kinds = new Set(cast.value?.steps.map(step => step.kind))
  return kinds.has('rain') && kinds.has('snow')
})

/** A label under the first bar and under each bar that starts on the hour. */
function axisLabel(step: NowcastStep, index: number): string | null {
  if (index === 0) return 'Now'
  // An hour mark right after "Now" would run into it.
  if (index === 1 || localMinute(step.start, props.timezone) !== 0) return null
  return format.hour(step.start, props.timezone)
}

function describe(step: NowcastStep): string {
  const span = `${time(step.start)} to ${time(step.end)}`
  if (step.kind === null) return `${span}: dry`
  const amount = step.kind === 'snow' ? `${format.snowfall(step.snowfall)} of snow` : format.precipitation(step.precipitation)
  return `${span}: ${step.intensity} ${step.kind}, ${amount}`
}

const BANDS = ['Heavy', 'Moderate', 'Light']
</script>

<template>
  <section
    v-if="cast"
    class="flex flex-col gap-2.5"
  >
    <TuiHeader
      as="h2"
      label="Next 3 hours"
      fill
    >
      <NuxtLink
        v-if="to"
        :to="to"
        class="tap text-meta text-accent transition-colors hover:text-accent-hover"
      >
        radar →
      </NuxtLink>
    </TuiHeader>

    <div class="border border-line bg-raised px-3.5 py-4 sm:px-5">
      <p class="font-medium text-hi">
        {{ title }}
      </p>
      <p class="text-small text-muted">
        {{ detail }}
      </p>

      <!-- The bars are a picture of the sentence above; each one also says its own figures. -->
      <div class="mt-4 flex gap-3 pb-5">
        <div
          aria-hidden="true"
          class="flex h-24 flex-col text-micro text-faint"
        >
          <span
            v-for="band in BANDS"
            :key="band"
            class="flex flex-1 items-center"
          >{{ band }}</span>
        </div>
        <div class="relative flex-1">
          <!-- Where light turns moderate and moderate turns heavy. -->
          <div
            aria-hidden="true"
            class="absolute inset-x-0 top-1/3 border-t border-line-soft"
          />
          <div
            aria-hidden="true"
            class="absolute inset-x-0 top-2/3 border-t border-line-soft"
          />
          <ol
            class="relative flex h-24 items-end gap-px border-b border-line sm:gap-1"
            aria-label="Precipitation in 15-minute steps"
          >
            <li
              v-for="(step, index) in cast.steps"
              :key="step.end"
              class="relative flex h-full flex-1 items-end"
              :title="describe(step)"
            >
              <span class="sr-only">{{ describe(step) }}</span>
              <span
                aria-hidden="true"
                class="block w-full"
                :class="step.kind === 'snow' ? 'bg-hi' : 'bg-accent'"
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

      <p class="mt-2 text-meta text-muted">
        <template v-if="hasBoth">
          <span
            aria-hidden="true"
            class="me-1 inline-block size-2 bg-accent"
          />rain
          <span
            aria-hidden="true"
            class="ms-2 me-1 inline-block size-2 bg-hi"
          />snow ·
        </template>
        From a short-range forecast model, not radar. Timing can be off by a quarter hour or more.
      </p>
    </div>
  </section>
</template>
