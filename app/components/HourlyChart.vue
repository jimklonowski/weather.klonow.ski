<script setup lang="ts">
import { barY, defineChart, lineY } from '@tanstack/charts'
import { crosshair } from '@tanstack/charts/crosshair'
import { createChartCursor, cursorHost } from '@tanstack/charts/cursor'
import { scaleBand } from '@tanstack/charts/scales/band'
import { scaleLinear } from '@tanstack/charts/scales/linear'
import { composeViews, grid, shareX } from '@tanstack/charts/view'
import type { HourlyForecast } from '#shared/types/weather'
import { rainAmount } from '#shared/utils/precipitation'
import { formatWeekday, localHour } from '#shared/utils/time'

/**
 * Temperature and chance of precipitation for the coming hours, as two stacked panels on a
 * shared time axis (two measures, two scales: never one dual-axis chart). The hour-by-hour
 * rows below the chart are its table view.
 *
 * Nuxt UI's Chart (TanStack Charts), drawn on the server. The two panels are two chart
 * definitions composed into one, so they share one pointer, one keyboard order and one tooltip.
 * Every color is one of the suite's tokens as a `var()`: the SVG carries it as written and the
 * browser resolves it, so a switch between dark and paper repaints the chart with no redraw.
 * The axis text, the grid and the tooltip's frame are the base layer's chart theme.
 */
const props = defineProps<{
  hours: HourlyForecast[]
  timezone: string
}>()

const format = useWeatherFormat()

// Temperature is the warm series and precipitation the accent, as everywhere else on the site.
const COLOR = { temperature: 'var(--color-warn)', precipitation: 'var(--color-accent)' } as const

// The chart in px. Each panel keeps a strip above its plot for its title, which is HTML laid over
// the chart (so it is the suite's label, with nothing for the chart to be told); the lower panel
// also keeps one below for the time axis. The same left and right in both keeps the plots flush.
const HEIGHT = 304
const GAP = 8
const TITLE = 24
const SIDES = { left: 40, right: 12 }
const TEMPERATURE = { top: 0, height: 168, margin: { ...SIDES, top: TITLE, bottom: 6 } }
const PRECIPITATION = { top: TEMPERATURE.height + GAP, margin: { ...SIDES, top: TITLE, bottom: 24 } }

/** One hour as the chart reads it: the temperature already in the reader's unit. */
interface Row {
  time: string
  temperature: number | null
  chance: number | null
  hour: HourlyForecast
}

const rows = computed<Row[]>(() => props.hours.map(hour => ({
  time: hour.time,
  temperature: hour.temperature === null ? null : format.temperatureValue(hour.temperature),
  chance: hour.precipitationProbability,
  hour
})))

const label = (hour: HourlyForecast) => `${formatWeekday(hour.time, props.timezone)} ${format.hour(hour.time, props.timezone)}`

// The hour in focus, as a value both panels read. A panel draws its pointer line only for a
// point of its own; with the hour shared, the other panel draws its line at that hour too.
const cursor = createChartCursor<string, number>()

const definition = computed(() => {
  const data = rows.value
  const zone = props.timezone
  const times = data.map(row => row.time)
  // One band an hour, in both panels: a point of the line sits over the middle of its bar.
  const x = () => scaleBand<string>().domain(times).padding(0)
  // The pointer's line, in each panel. It follows the hour in focus, whichever panel that is in.
  const pointer = () => crosshair({ x: true, y: false })

  const temperature = defineChart({
    marks: [
      // Straight segments: no curves in the terminal look. An hour with no value is a gap.
      lineY(data, { x: 'time', y: 'temperature', stroke: COLOR.temperature, strokeWidth: 2 }),
      pointer()
    ],
    scales: {
      x: { scale: x(), axis: { ticks: false } },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: { line: false, ticks: { count: 3, size: 0, format: (value: number) => `${value}°` } }
      }
    },
    margin: TEMPERATURE.margin
  })

  const precipitation = defineChart(({ width }) => {
    // A bar fills 65% of its hour and is never wider than 8px.
    const step = Math.max(0, width - SIDES.left - SIDES.right) / Math.max(1, times.length)
    return {
      marks: [
        barY(data, { x: 'time', y: 'chance', fill: COLOR.precipitation, inset: Math.max(step * 0.175, (step - 8) / 2) }),
        pointer()
      ],
      scales: {
        x: {
          scale: x(),
          axis: {
            ticks: {
              // A label every six hours, or every twelve where six hours are too narrow to hold
              // one; midnight carries the weekday instead of the time.
              values: times.filter(time => localHour(time, zone) % (step * 6 < 48 ? 12 : 6) === 0),
              size: 0,
              format: (time: string) => localHour(time, zone) === 0 ? formatWeekday(time, zone) : format.hour(time, zone)
            }
          }
        },
        y: {
          scale: scaleLinear().domain([0, 100]),
          grid: true,
          axis: { line: false, ticks: { values: [0, 50, 100], size: 0 } }
        }
      },
      margin: PRECIPITATION.margin
    }
  })

  const panels = composeViews({
    views: { temperature, precipitation },
    layout: grid({
      rows: [{ id: 'temperature', size: TEMPERATURE.height }, { id: 'precipitation', grow: 1 }],
      columns: [{ id: 'main', grow: 1 }],
      gap: GAP,
      cells: {
        temperature: { row: 'temperature', column: 'main' },
        precipitation: { row: 'precipitation', column: 'main' }
      }
    }),
    links: [shareX('temperature', 'precipitation')]
  })

  return defineChart(panels, {
    // Anywhere over the chart picks the nearest hour: no dead zones between the points.
    focus: 'group-x',
    maxFocusDistance: Number.POSITIVE_INFINITY,
    cursor: { use: cursorHost, controller: cursor, mode: 'focus', match: 'x' }
  })
})

/** The hour under the pointer or the keyboard, from whichever panel's mark has the focus. */
const focused = shallowRef<HourlyForecast | null>(null)

function onFocus(point: { datum: unknown } | null) {
  focused.value = (point?.datum as Row | undefined)?.hour ?? null
}

function precipitationText(hour: HourlyForecast): string {
  const falls = (hour.precipitation ?? 0) > 0 || (hour.snowfall ?? 0) > 0
  return `${format.percent(hour.precipitationProbability)}${falls ? ` · ${format.rainAndSnow(rainAmount(hour), hour.snowfall)}` : ''}`
}

// What a screen reader is told for the hour in focus: the tooltip's lines as one sentence. Left
// to itself the chart would read out the hour as its ISO timestamp.
const tooltip = computed(() => {
  const hour = focused.value
  return {
    content: {
      side: 'top' as const,
      sideOffset: 10,
      ariaLabel: hour
        ? `${label(hour)}, temperature ${format.temperature(hour.temperature)}, precipitation ${precipitationText(hour)}`
        : undefined
    }
  }
})
</script>

<template>
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      :label="`Next ${hours.length} hours`"
      fill
    />
    <div class="border border-line bg-raised p-3.5 sm:px-5">
      <div class="relative">
        <p
          class="tui-label absolute left-0 leading-none"
          :style="{ top: `${TEMPERATURE.top}px` }"
        >
          Temperature ({{ format.labels.value.temperature }})
        </p>
        <p
          class="tui-label absolute left-0 leading-none"
          :style="{ top: `${PRECIPITATION.top}px` }"
        >
          Chance of precipitation (%)
        </p>
        <UChart
          :definition="definition"
          :height="HEIGHT"
          :aria-label="`Chart of temperature and chance of precipitation for the next ${hours.length} hours. The same values are listed hour by hour below.`"
          :tooltip="tooltip"
          :ui="{ root: 'chart-touch' }"
          @focus-change="onFocus"
        >
          <template #tooltip>
            <div
              v-if="focused"
              class="min-w-32 border border-line-accent bg-raised px-2.5 py-1.5 text-meta text-body shadow-(--panel-shadow)"
            >
              <p class="mb-1 text-hi">
                {{ label(focused) }}
              </p>
              <p class="flex items-center gap-1.5">
                <span
                  class="size-2 shrink-0"
                  :style="{ background: COLOR.temperature }"
                />
                Temperature {{ format.temperature(focused.temperature) }}
              </p>
              <p class="flex items-center gap-1.5">
                <span
                  class="size-2 shrink-0"
                  :style="{ background: COLOR.precipitation }"
                />
                Precipitation {{ precipitationText(focused) }}
              </p>
            </div>
          </template>
        </UChart>
      </div>
    </div>
  </section>
</template>
