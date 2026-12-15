<script setup lang="ts">
import type { DailyForecast } from '#shared/types/weather'
import { conditionLabel } from '#shared/utils/conditions'
import { temperatureExtent, upcomingDays } from '#shared/utils/forecast'
import { formatLocationName } from '#shared/utils/location'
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
      <section class="overflow-hidden rounded-2xl border border-default bg-default">
        <details
          v-for="(day, index) in days"
          :key="day.date"
          :open="index === 0"
          class="group border-b border-default last:border-b-0"
        >
          <summary class="grid cursor-pointer list-none grid-cols-[4.5rem_2.25rem_minmax(0,1fr)_2.75rem_2.25rem_minmax(2.5rem,7rem)_2.25rem_1.25rem] items-center gap-2 px-4 py-2.5 outline-primary hover:bg-elevated/50 focus-visible:outline-2 focus-visible:-outline-offset-2 sm:gap-3 sm:px-7 [&::-webkit-details-marker]:hidden">
            <span>
              <span class="block font-semibold text-highlighted">{{ relativeDayLabel(midday(day), timezone, now) }}</span>
              <span class="block text-xs text-muted">{{ formatMonthDay(midday(day), timezone) }}</span>
            </span>
            <WeatherIcon
              :condition="day.condition"
              decorative
              class="size-9"
            />
            <span class="truncate text-sm text-default">{{ conditionLabel(day.condition) }}</span>
            <span
              class="flex items-center justify-end gap-0.5 text-xs font-semibold tabular-nums"
              :class="(day.precipitationProbabilityMax ?? 0) >= 20 ? 'text-cool' : 'text-dimmed'"
            >
              <UIcon
                name="i-lucide-droplet"
                class="size-3"
              />
              {{ format.percent(day.precipitationProbabilityMax) }}
            </span>
            <span
              class="text-end text-muted tabular-nums"
              :aria-label="`Low ${format.temperature(day.temperatureMin)}`"
            >{{ format.temperature(day.temperatureMin) }}</span>
            <TemperatureRange
              :day="day"
              :extent="extent"
            />
            <span
              class="font-semibold text-highlighted tabular-nums"
              :aria-label="`High ${format.temperature(day.temperatureMax)}`"
            >{{ format.temperature(day.temperatureMax) }}</span>
            <UIcon
              name="i-lucide-chevron-down"
              class="size-4 text-muted transition-transform group-open:rotate-180"
            />
          </summary>

          <div class="border-t border-default bg-muted/60 px-4 py-4 sm:px-7">
            <dl class="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <dt class="text-xs text-muted">
                  Feels like
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ format.temperature(day.apparentTemperatureMax) }} / {{ format.temperature(day.apparentTemperatureMin) }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Precipitation
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ format.precipitation(day.precipitationSum) }}
                  <span
                    v-if="(day.snowfallSum ?? 0) > 0"
                    class="font-normal text-muted"
                  >· snow {{ format.snowfall(day.snowfallSum) }}</span>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Wind
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ format.wind(day.windSpeedMax) }} {{ format.direction(day.windDirectionDominant) }}
                  <span
                    v-if="day.windGustMax !== null"
                    class="font-normal text-muted"
                  >· gusts {{ format.wind(day.windGustMax, false) }}</span>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  UV index
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ day.uvIndexMax === null ? '—' : Math.round(day.uvIndexMax) }}
                  <span
                    v-if="uvCategory(day.uvIndexMax)"
                    class="font-normal text-muted"
                  >{{ uvCategory(day.uvIndexMax)!.label }}</span>
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Sunrise / sunset
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ day.sunrise ? format.time(day.sunrise, timezone) : '—' }} / {{ day.sunset ? format.time(day.sunset, timezone) : '—' }}
                </dd>
              </div>
              <div>
                <dt class="text-xs text-muted">
                  Daylight
                </dt>
                <dd class="font-medium text-highlighted">
                  {{ formatDuration(day.daylightDuration) }}
                </dd>
              </div>
            </dl>
            <NuxtLink
              :to="{ path: sectionPath('hourly'), hash: `#d-${day.date}` }"
              class="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              Hour by hour
              <UIcon
                name="i-lucide-arrow-right"
                class="size-4"
              />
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
