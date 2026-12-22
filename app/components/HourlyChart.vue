<script setup lang="ts">
import type { HourlyForecast } from '#shared/types/weather'
import { rainAmount } from '#shared/utils/precipitation'
import { formatWeekday, localHour } from '#shared/utils/time'

/**
 * Temperature and chance of precipitation for the coming hours, as two stacked panels on a
 * shared time axis (two measures, two scales: never one dual-axis chart). The hour-by-hour
 * rows below the chart are its table view.
 */
const props = defineProps<{
  hours: HourlyForecast[]
  timezone: string
}>()

const format = useWeatherFormat()

// Every color in the chart is one of the suite's tokens, read from the preset the reader is on
// (useSuiteTheme, base layer): the values themselves, since ECharts writes them into SVG
// attributes, where a `var(--color-…)` would not resolve. `preset` is reactive, so a switch
// between dark and paper redraws the chart in the other mode's colors.
const { preset } = useSuiteTheme()

// The page's own mono face, for the axis and tooltip text ECharts draws.
const fontFamily = ref('monospace')
onMounted(() => {
  fontFamily.value = getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim() || 'monospace'
})

// The two panels, in px from the top of the chart; the HTML labels over them use the same numbers.
const TEMPERATURE = { top: 26, height: 138 }
const PRECIPITATION = { top: 214, height: 64 }

const option = computed<ECOption>(() => {
  const t = preset.value.tokens
  // Temperature is the warm series and precipitation the accent, as everywhere else on the site.
  const c = { temp: t.warn, precip: t.accent, grid: t.line, axis: t.mark, ink: t.body, surface: t.raised, edge: t['line-accent'] }
  const zone = props.timezone
  const hours = props.hours
  const label = (hour: HourlyForecast) => `${formatWeekday(hour.time, zone)} ${format.hour(hour.time, zone)}`
  const categories = hours.map(label)
  const axisText = { color: c.axis, fontSize: 11 }

  return {
    animation: false,
    textStyle: { fontFamily: fontFamily.value },
    grid: [
      { left: 40, right: 12, ...TEMPERATURE },
      { left: 40, right: 12, ...PRECIPITATION }
    ],
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: c.axis, width: 1 } },
      backgroundColor: c.surface,
      borderColor: c.edge,
      borderRadius: 0,
      padding: [6, 10],
      // The tooltip is HTML, so the panel shadow can stay a variable.
      extraCssText: 'box-shadow: var(--panel-shadow);',
      textStyle: { color: c.ink, fontSize: 11, fontFamily: fontFamily.value },
      formatter: (params: unknown) => {
        const first = (params as { dataIndex: number }[])[0]
        const hour = first ? hours[first.dataIndex] : undefined
        if (!hour) return ''
        const mark = (color: string) => `<span style="display:inline-block;width:8px;height:8px;background:${color};margin-right:6px"></span>`
        const falls = (hour.precipitation ?? 0) > 0 || (hour.snowfall ?? 0) > 0
        return [
          `<span style="color:${t.hi}">${label(hour)}</span>`,
          `${mark(c.temp)}Temperature ${format.temperature(hour.temperature)}`,
          `${mark(c.precip)}Precipitation ${format.percent(hour.precipitationProbability)}${falls ? ` · ${format.rainAndSnow(rainAmount(hour), hour.snowfall)}` : ''}`
        ].join('<br>')
      }
    },
    xAxis: [
      {
        type: 'category',
        gridIndex: 0,
        data: categories,
        boundaryGap: true,
        axisLabel: { show: false },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: c.grid } }
      },
      {
        type: 'category',
        gridIndex: 1,
        data: categories,
        boundaryGap: true,
        axisTick: { show: false },
        axisLine: { lineStyle: { color: c.grid } },
        axisLabel: {
          ...axisText,
          // On a narrow chart a label that would run into its neighbour is dropped.
          hideOverlap: true,
          // A label every six hours; midnight carries the weekday instead of the time.
          interval: (index: number) => hours[index] !== undefined && localHour(hours[index].time, zone) % 6 === 0,
          formatter: (_value: string, index: number) => {
            const hour = hours[index]
            if (!hour) return ''
            return localHour(hour.time, zone) === 0 ? formatWeekday(hour.time, zone) : format.hour(hour.time, zone)
          }
        }
      }
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        scale: true,
        splitNumber: 3,
        axisLabel: { ...axisText, formatter: '{value}°' },
        splitLine: { lineStyle: { color: c.grid } }
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 100,
        interval: 50,
        axisLabel: axisText,
        splitLine: { lineStyle: { color: c.grid } }
      }
    ],
    series: [
      {
        name: 'Temperature',
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: hours.map(hour => hour.temperature === null ? null : format.temperatureValue(hour.temperature)),
        // Straight segments and a square marker: no curves in the terminal look.
        showSymbol: false,
        symbol: 'rect',
        symbolSize: 7,
        lineStyle: { width: 2, color: c.temp },
        itemStyle: { color: c.temp, borderColor: c.surface, borderWidth: 2 }
      },
      {
        name: 'Chance of precipitation',
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: hours.map(hour => hour.precipitationProbability),
        barMaxWidth: 8,
        barCategoryGap: '35%',
        itemStyle: { color: c.precip }
      }
    ]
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
      <ClientOnly>
        <div
          role="img"
          :aria-label="`Chart of temperature and chance of precipitation for the next ${hours.length} hours. The same values are listed hour by hour below.`"
          class="relative h-76"
        >
          <!-- The panel titles are HTML over the chart, so they are the suite's label (face, size
               and color from the theme) with nothing for ECharts to be told. -->
          <p
            class="tui-label absolute left-0 leading-none"
            :style="{ top: `${TEMPERATURE.top - 22}px` }"
          >
            Temperature ({{ format.labels.value.temperature }})
          </p>
          <p
            class="tui-label absolute left-0 leading-none"
            :style="{ top: `${PRECIPITATION.top - 22}px` }"
          >
            Chance of precipitation (%)
          </p>
          <VChart
            :option="option"
            autoresize
          />
        </div>
        <template #fallback>
          <USkeleton class="h-76 w-full" />
        </template>
      </ClientOnly>
    </div>
  </section>
</template>
