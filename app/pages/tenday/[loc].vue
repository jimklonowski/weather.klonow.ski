<script setup lang="ts">
import type { DailyForecast } from '#shared/types/weather'
import { conditionLabel } from '#shared/utils/conditions'
import { temperatureExtent, upcomingDays } from '#shared/utils/forecast'
import { formatLocationName } from '#shared/utils/location'
import { rainAmount } from '#shared/utils/precipitation'
import { formatMonthDay, relativeDayLabel } from '#shared/utils/time'
import { formatDuration, uvCategory } from '#shared/utils/units'

const { data, error, refresh } = await useWeatherBundle()
throwIfLocationNotFound(error.value)

const now = useNow()
const format = useWeatherFormat()
const { sectionPath } = useLocationNav()

const timezone = computed(() => data.value?.forecast.timezone ?? 'UTC')
const days = computed(() => data.value ? upcomingDays(data.value.forecast.daily, now.value, timezone.value, 10) : [])
const extent = computed(() => temperatureExtent(days.value))

/** Noon of the local day: safely inside the date whatever the UTC offset. */
function midday(day: DailyForecast): number {
  return new Date(day.time).getTime() + 12 * 3600 * 1000
}

useSeoMeta({
  title: () => data.value ? `${formatLocationName(data.value.location)} 10-day forecast` : '10-day forecast',
  description: () => data.value ? `10-day weather forecast for ${formatLocationName(data.value.location)}.` : undefined
})
</script>

<template>
  <LocationShell
    :bundle="data"
    :failed="Boolean(error)"
    heading="10-day forecast"
    @retry="refresh()"
  >
    <template #default="{ bundle }">
      <PrecipitationOutlook
        :hourly="bundle.forecast.hourly"
        :timezone="timezone"
        :now="now"
        :to="sectionPath('hourly')"
      />

      <section class="border border-line bg-raised">
        <details
          v-for="(day, index) in days"
          :key="day.date"
          :open="index === 0"
          class="group border-b border-line-soft last:border-b-0"
        >
          <summary class="grid min-h-11 cursor-pointer list-none grid-cols-[4rem_2rem_minmax(0,1fr)_2.75rem_2.25rem_minmax(2.5rem,7rem)_2.25rem_1rem] items-center gap-2 px-3.5 py-2 transition-colors hover:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:gap-3 sm:px-5 [&::-webkit-details-marker]:hidden">
            <span class="leading-tight">
              <span class="block font-medium text-hi">{{ relativeDayLabel(midday(day), timezone, now) }}</span>
              <span class="block text-meta text-muted">{{ formatMonthDay(midday(day), timezone) }}</span>
            </span>
            <WeatherIcon
              :condition="day.condition"
              decorative
              class="size-8"
            />
            <span class="truncate text-small text-body">{{ conditionLabel(day.condition) }}</span>
            <span
              class="flex items-center justify-end gap-0.5 text-meta"
              :class="(day.precipitationProbabilityMax ?? 0) >= 20 ? 'text-accent' : 'text-faint'"
            >
              <UIcon
                name="i-lucide-droplet"
                class="size-3"
              />
              {{ format.percent(day.precipitationProbabilityMax) }}
            </span>
            <span
              class="text-end text-muted"
              :aria-label="`Low ${format.temperature(day.temperatureMin)}`"
            >{{ format.temperature(day.temperatureMin) }}</span>
            <TemperatureRange
              :day="day"
              :extent="extent"
            />
            <span
              class="font-medium text-hi"
              :aria-label="`High ${format.temperature(day.temperatureMax)}`"
            >{{ format.temperature(day.temperatureMax) }}</span>
            <span
              aria-hidden="true"
              class="text-center text-muted group-open:text-accent"
            ><span class="group-open:hidden">▸</span><span class="hidden group-open:inline">▾</span></span>
          </summary>

          <div class="border-t border-line-soft bg-inset px-3.5 py-4 sm:px-5">
            <dl class="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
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
                    v-if="uvCategory(day.uvIndexMax)"
                    class="text-muted"
                  >{{ uvCategory(day.uvIndexMax)!.label }}</span>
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
            <NuxtLink
              :to="{ path: sectionPath('hourly'), hash: `#d-${day.date}` }"
              class="tap mt-4 inline-block text-meta text-accent transition-colors hover:text-accent-hover"
            >
              hour by hour →
            </NuxtLink>
          </div>
        </details>
      </section>

      <DataFreshness
        :bundle="bundle"
        :timezone="timezone"
        :now="now"
      />
    </template>
  </LocationShell>
</template>
