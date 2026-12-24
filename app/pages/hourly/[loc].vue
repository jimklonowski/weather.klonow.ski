<script setup lang="ts">
import { conditionLabel } from '#shared/utils/conditions'
import type { SunEventKind } from '#shared/utils/forecast'
import { groupHoursByDay, upcomingHours, withSunEvents } from '#shared/utils/forecast'
import { formatLocationName } from '#shared/utils/location'
import { formatLongDate, relativeDayLabel } from '#shared/utils/time'

const { data, error, refresh } = await useWeatherBundle()
throwIfLocationNotFound(error.value)

const now = useSuiteNow()
const format = useWeatherFormat()

const timezone = computed(() => data.value?.forecast.timezone ?? 'UTC')
const hours = computed(() => data.value ? upcomingHours(data.value.forecast.hourly, now.value, 240) : [])
const chartHours = computed(() => hours.value.slice(0, 48))
const days = computed(() => {
  const daily = data.value?.forecast.daily ?? []
  return groupHoursByDay(hours.value, timezone.value)
    .map(day => ({ ...day, rows: withSunEvents(day.hours, daily) }))
})

const SUN_EVENTS: Record<SunEventKind, { label: string, icon: string }> = {
  sunrise: { label: 'Sunrise', icon: 'i-meteocons-sunrise-fill' },
  sunset: { label: 'Sunset', icon: 'i-meteocons-sunset-fill' }
}

/** The hour whose detail row is open; one at a time keeps a 240-row list readable. */
const openHour = ref<string | null>(null)

/**
 * Columns the table shows at this width, counted from the hour's own row. The detail cell has to
 * span exactly that many: a wider `colspan` would add columns to a fixed-layout table and squeeze
 * the real ones.
 */
const columnCount = ref(8)

function measureColumns(row: Element | null | undefined) {
  if (!(row instanceof HTMLTableRowElement)) return
  const visible = [...row.cells].filter(cell => cell.getClientRects().length > 0).length
  if (visible > 0) columnCount.value = visible
}

function detailId(time: string): string {
  return `hour-detail-${new Date(time).getTime()}`
}

function toggleHour(time: string, event: MouseEvent) {
  measureColumns(event.currentTarget as Element | null)
  openHour.value = openHour.value === time ? null : time
}

/** A resize or a turn of the phone can cross a breakpoint and change the column count. */
function remeasure() {
  if (openHour.value) measureColumns(document.getElementById(detailId(openHour.value))?.previousElementSibling)
}

onMounted(() => window.addEventListener('resize', remeasure))
onBeforeUnmount(() => window.removeEventListener('resize', remeasure))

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

      <p class="text-meta text-muted">
        Select an hour for gusts, dew point, cloud cover, visibility and pressure.
      </p>

      <section
        v-for="day in days"
        :id="`d-${day.date}`"
        :key="day.date"
        class="flex scroll-mt-32 flex-col gap-2.5"
      >
        <TuiHeader
          as="h2"
          :label="relativeDayLabel(day.hours[0]!.time, timezone, now, 'long')"
          fill
        >
          <span class="text-meta text-faint">{{ formatLongDate(day.hours[0]!.time, timezone) }}</span>
        </TuiHeader>
        <div class="overflow-x-auto border border-line bg-raised">
          <table class="w-full table-fixed text-row">
            <thead class="tui-label">
              <tr class="border-b border-line bg-inset">
                <th
                  scope="col"
                  class="w-17 py-2 ps-3.5 pe-2 text-start font-medium sm:w-28 sm:ps-5"
                >
                  Time
                </th>
                <!-- Below a desktop width the icon alone names the conditions (the words are still
                     there for a screen reader): in a mono face "Partly cloudy" is wider than the
                     column, and ran into the temperature beside it. Wind takes the slack instead,
                     so it has no fixed width until the words come back. -->
                <th
                  scope="col"
                  class="w-11 p-2 text-start font-medium lg:w-auto"
                >
                  <span class="max-lg:sr-only">Conditions</span>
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
                  class="w-16 px-1 py-2 text-end font-medium sm:w-32 sm:px-2 md:w-36"
                >
                  Precip
                </th>
                <th
                  scope="col"
                  class="py-2 ps-2 pe-3.5 text-end font-medium md:pe-2 lg:w-40"
                >
                  Wind
                </th>
                <th
                  scope="col"
                  class="hidden w-28 py-2 ps-2 pe-5 text-end font-medium md:table-cell lg:pe-2"
                >
                  Humidity
                </th>
                <th
                  scope="col"
                  class="hidden w-24 py-2 ps-2 pe-5 text-end font-medium lg:table-cell"
                >
                  UV
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line-soft">
              <template
                v-for="row in day.rows"
                :key="`${row.kind}-${row.time}`"
              >
                <!-- The whole row toggles its detail. The button in the first cell is what a keyboard
                     or screen reader uses; its click reaches the row's handler by bubbling. -->
                <tr
                  v-if="row.kind === 'hour'"
                  class="cursor-pointer transition-colors hover:bg-row-hover"
                  :class="{ 'bg-row-hover': openHour === row.hour.time }"
                  @click="toggleHour(row.hour.time, $event)"
                >
                  <th
                    scope="row"
                    class="py-1.5 ps-3.5 pe-2 text-start font-normal whitespace-nowrap text-hi sm:ps-5"
                  >
                    <button
                      type="button"
                      class="cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      :aria-expanded="openHour === row.hour.time"
                      :aria-controls="openHour === row.hour.time ? detailId(row.hour.time) : undefined"
                    >
                      {{ format.hour(row.hour.time, timezone) }}
                      <!-- No room for the marker beside the time on a phone. -->
                      <span
                        aria-hidden="true"
                        class="ms-1 hidden sm:inline"
                        :class="openHour === row.hour.time ? 'text-accent' : 'text-muted'"
                      >{{ openHour === row.hour.time ? '▾' : '▸' }}</span>
                    </button>
                  </th>
                  <td class="px-2 py-1.5">
                    <span class="flex items-center gap-2">
                      <WeatherIcon
                        :condition="row.hour.condition"
                        :is-day="row.hour.isDay"
                        decorative
                        class="size-7"
                      />
                      <span class="text-body max-lg:sr-only">{{ conditionLabel(row.hour.condition, row.hour.isDay) }}</span>
                    </span>
                  </td>
                  <td class="px-2 py-1.5 text-end num-display text-title">
                    {{ format.temperature(row.hour.temperature) }}
                  </td>
                  <td class="hidden px-2 py-1.5 text-end text-muted sm:table-cell">
                    {{ format.temperature(row.hour.apparentTemperature) }}
                  </td>
                  <!-- Less padding on a phone: a snowflake and an amount have to fit under the chance. -->
                  <td class="px-1 py-1.5 text-end whitespace-nowrap sm:px-2">
                    <span :class="(row.hour.precipitationProbability ?? 0) >= 20 ? 'text-accent' : 'text-muted'">{{ format.percent(row.hour.precipitationProbability) }}</span>
                    <!-- The amount in the hour's own terms: the depth of snow, or else the liquid.
                         On a phone it goes under the chance. -->
                    <span
                      v-if="(row.hour.snowfall ?? 0) > 0"
                      class="block text-meta text-muted sm:ms-1 sm:inline"
                    >
                      <UIcon
                        name="i-lucide-snowflake"
                        aria-hidden="true"
                        class="size-3 align-[-1px]"
                      />
                      <span class="sr-only">snow</span>
                      {{ format.snowfall(row.hour.snowfall) }}
                    </span>
                    <span
                      v-else-if="(row.hour.precipitation ?? 0) > 0"
                      class="block text-meta text-muted sm:ms-1 sm:inline"
                    >{{ format.precipitation(row.hour.precipitation) }}</span>
                  </td>
                  <td class="py-1.5 ps-2 pe-3.5 text-end whitespace-nowrap text-body md:pe-2">
                    {{ format.wind(row.hour.windSpeed, false) }}
                    <span class="text-meta text-muted">{{ format.labels.value.wind }} {{ format.direction(row.hour.windDirection) }}</span>
                  </td>
                  <td class="hidden py-1.5 ps-2 pe-5 text-end text-muted md:table-cell lg:pe-2">
                    {{ format.percent(row.hour.humidity) }}
                  </td>
                  <td class="hidden py-1.5 ps-2 pe-5 text-end text-muted lg:table-cell">
                    {{ row.hour.uvIndex === null ? '—' : Math.round(row.hour.uvIndex) }}
                  </td>
                </tr>
                <tr
                  v-if="row.kind === 'hour' && openHour === row.hour.time"
                  :id="detailId(row.hour.time)"
                  class="bg-inset"
                >
                  <td
                    :colspan="columnCount"
                    class="px-3.5 py-4 sm:px-5"
                  >
                    <!-- The table drops the words for the conditions on a narrow screen; say them here. -->
                    <p class="mb-3 text-body lg:hidden">
                      {{ conditionLabel(row.hour.condition, row.hour.isDay) }}
                    </p>
                    <HourDetail :hour="row.hour" />
                  </td>
                </tr>
                <tr
                  v-else-if="row.kind !== 'hour'"
                  class="bg-inset"
                >
                  <td
                    colspan="2"
                    class="py-1.5 ps-3.5 pe-2 sm:ps-5"
                  >
                    <span class="flex items-center gap-2 whitespace-nowrap">
                      <span class="min-w-12 text-hi sm:w-21">{{ format.time(row.time, timezone) }}</span>
                      <UIcon
                        :name="SUN_EVENTS[row.kind].icon"
                        aria-hidden="true"
                        class="size-7 shrink-0 in-data-[mode=paper]:drop-shadow-[0_0_1px_var(--color-muted)]"
                      />
                      <span class="text-label font-medium tracking-[0.14em] text-warn uppercase">{{ SUN_EVENTS[row.kind].label }}</span>
                    </span>
                  </td>
                  <!-- Empty cells mirror the hour rows so the row keeps its full width at every breakpoint. -->
                  <td />
                  <td class="hidden sm:table-cell" />
                  <td />
                  <td />
                  <td class="hidden md:table-cell" />
                  <td class="hidden lg:table-cell" />
                </tr>
              </template>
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
