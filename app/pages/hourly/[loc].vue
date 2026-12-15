<script setup lang="ts">
import { conditionLabel } from '#shared/utils/conditions'
import { groupHoursByDay, upcomingHours } from '#shared/utils/forecast'
import { formatLocationName } from '#shared/utils/location'
import { formatLongDate, relativeDayLabel } from '#shared/utils/time'

const { data, error, refresh } = await useWeatherBundle()
throwIfLocationNotFound(error.value)

const now = useNow()
const format = useWeatherFormat()

const timezone = computed(() => data.value?.forecast.timezone ?? 'UTC')
const hours = computed(() => data.value ? upcomingHours(data.value.forecast.hourly, now.value, 240) : [])
const chartHours = computed(() => hours.value.slice(0, 48))
const days = computed(() => groupHoursByDay(hours.value, timezone.value))

useSeoMeta({
  title: () => data.value ? `${formatLocationName(data.value.location)} hourly forecast` : 'Hourly forecast',
  description: () => data.value ? `Hour-by-hour forecast for ${formatLocationName(data.value.location)}.` : undefined
})
</script>

<template>
  <LocationShell
    :bundle="data"
    :failed="Boolean(error)"
    heading="Hourly forecast"
    @retry="refresh()"
  >
    <template #default="{ bundle }">
      <HourlyChart
        v-if="chartHours.length > 1"
        :hours="chartHours"
        :timezone="timezone"
      />

      <section
        v-for="day in days"
        :id="`d-${day.date}`"
        :key="day.date"
        class="scroll-mt-32 overflow-hidden rounded-2xl border border-default bg-default"
      >
        <h2 class="border-b border-default bg-elevated/50 px-5 py-3 font-display font-semibold text-highlighted sm:px-7">
          {{ relativeDayLabel(day.hours[0]!.time, timezone, now, 'long') }}
          <span class="ms-1 text-sm font-normal text-muted">{{ formatLongDate(day.hours[0]!.time, timezone) }}</span>
        </h2>
        <div class="overflow-x-auto">
          <table class="w-full table-fixed text-sm">
            <thead class="text-xs text-muted">
              <tr class="border-b border-default">
                <th
                  scope="col"
                  class="w-17 py-2 ps-5 pe-2 text-start font-medium sm:w-28 sm:ps-7"
                >
                  Time
                </th>
                <th
                  scope="col"
                  class="p-2 text-start font-medium"
                >
                  Conditions
                </th>
                <th
                  scope="col"
                  class="w-14 p-2 text-end font-medium sm:w-24"
                >
                  Temp
                </th>
                <th
                  scope="col"
                  class="hidden w-28 p-2 text-end font-medium sm:table-cell"
                >
                  Feels like
                </th>
                <th
                  scope="col"
                  class="w-14 p-2 text-end font-medium sm:w-36"
                >
                  Precip
                </th>
                <th
                  scope="col"
                  class="w-28 py-2 ps-2 pe-5 text-end font-medium sm:w-40 md:pe-2"
                >
                  Wind
                </th>
                <th
                  scope="col"
                  class="hidden w-28 py-2 ps-2 pe-7 text-end font-medium md:table-cell lg:pe-2"
                >
                  Humidity
                </th>
                <th
                  scope="col"
                  class="hidden w-24 py-2 ps-2 pe-7 text-end font-medium lg:table-cell"
                >
                  UV
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-default tabular-nums">
              <tr
                v-for="hour in day.hours"
                :key="hour.time"
              >
                <th
                  scope="row"
                  class="py-2 ps-5 pe-2 text-start font-medium whitespace-nowrap text-highlighted sm:ps-7"
                >
                  {{ format.hour(hour.time, timezone) }}
                </th>
                <td class="p-2">
                  <span class="flex items-center gap-2">
                    <WeatherIcon
                      :condition="hour.condition"
                      :is-day="hour.isDay"
                      decorative
                      class="size-7"
                    />
                    <span class="text-default">{{ conditionLabel(hour.condition, hour.isDay) }}</span>
                  </span>
                </td>
                <td class="p-2 text-end font-display text-base font-semibold text-highlighted">
                  {{ format.temperature(hour.temperature) }}
                </td>
                <td class="hidden p-2 text-end text-muted sm:table-cell">
                  {{ format.temperature(hour.apparentTemperature) }}
                </td>
                <td class="p-2 text-end whitespace-nowrap">
                  <span :class="(hour.precipitationProbability ?? 0) >= 20 ? 'font-semibold text-cool' : 'text-muted'">{{ format.percent(hour.precipitationProbability) }}</span>
                  <span
                    v-if="(hour.precipitation ?? 0) > 0"
                    class="ms-1 hidden text-xs text-muted sm:inline"
                  >{{ format.precipitation(hour.precipitation) }}</span>
                </td>
                <td class="py-2 ps-2 pe-5 text-end whitespace-nowrap text-default md:pe-2">
                  {{ format.wind(hour.windSpeed, false) }}
                  <span class="text-xs text-muted">{{ format.labels.value.wind }} {{ format.direction(hour.windDirection) }}</span>
                </td>
                <td class="hidden py-2 ps-2 pe-7 text-end text-muted md:table-cell lg:pe-2">
                  {{ format.percent(hour.humidity) }}
                </td>
                <td class="hidden py-2 ps-2 pe-7 text-end text-muted lg:table-cell">
                  {{ hour.uvIndex === null ? '—' : Math.round(hour.uvIndex) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <DataFreshness
        :bundle="bundle"
        :timezone="timezone"
        :now="now"
      />
    </template>
  </LocationShell>
</template>
