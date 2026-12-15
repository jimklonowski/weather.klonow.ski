<script setup lang="ts">
import type { HourlyForecast } from '#shared/types/weather'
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
const colorMode = useColorMode()

// Chart colours come from the theme's CSS variables so light and dark each use their own steps.
const palette = ref({ temp: '#c2570c', precip: '#3b82d6', grid: '#e3e8ef', text: '#4d5c75', ink: '#0f1b2d', surface: '#ffffff' })

function readPalette() {
  const style = getComputedStyle(document.documentElement)
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback
  palette.value = {
    temp: read('--wx-chart-temp', palette.value.temp),
    precip: read('--wx-chart-precip', palette.value.precip),
    grid: read('--wx-chart-grid', palette.value.grid),
    text: read('--ui-text-muted', palette.value.text),
    ink: read('--ui-text-highlighted', palette.value.ink),
    surface: read('--ui-bg', palette.value.surface)
  }
}

onMounted(readPalette)
watch(() => colorMode.value, () => nextTick(readPalette))

const option = computed<ECOption>(() => {
  const c = palette.value
  const zone = props.timezone
  const hours = props.hours
  const label = (hour: HourlyForecast) => `${formatWeekday(hour.time, zone)} ${format.hour(hour.time, zone)}`
  const categories = hours.map(label)
  const axisText = { color: c.text, fontSize: 11 }

  return {
    animation: false,
    textStyle: { fontFamily: 'Inter, system-ui, sans-serif' },
    title: [
      { text: `Temperature (${format.labels.value.temperature})`, left: 0, top: 0, textStyle: { color: c.text, fontSize: 12, fontWeight: 500 } },
      { text: 'Chance of precipitation (%)', left: 0, top: 186, textStyle: { color: c.text, fontSize: 12, fontWeight: 500 } }
    ],
    grid: [
      { left: 40, right: 12, top: 28, height: 136 },
      { left: 40, right: 12, top: 214, height: 64 }
    ],
    axisPointer: { link: [{ xAxisIndex: 'all' }] },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: c.text, width: 1 } },
      backgroundColor: c.surface,
      borderColor: c.grid,
      textStyle: { color: c.ink, fontSize: 12 },
      formatter: (params: unknown) => {
        const first = (params as { dataIndex: number }[])[0]
        const hour = first ? hours[first.dataIndex] : undefined
        if (!hour) return ''
        const dot = (color: string) => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>`
        return [
          `<strong>${label(hour)}</strong>`,
          `${dot(c.temp)}Temperature ${format.temperature(hour.temperature)}`,
          `${dot(c.precip)}Precipitation ${format.percent(hour.precipitationProbability)}`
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
        smooth: 0.25,
        showSymbol: false,
        symbolSize: 8,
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
        itemStyle: { color: c.precip, borderRadius: [4, 4, 0, 0] }
      }
    ]
  }
})
</script>

<template>
  <section class="rounded-2xl border border-default bg-default p-5 sm:px-7">
    <h2 class="font-display text-lg font-semibold text-highlighted">
      Next {{ hours.length }} hours
    </h2>
    <ClientOnly>
      <div
        role="img"
        :aria-label="`Chart of temperature and chance of precipitation for the next ${hours.length} hours. The same values are listed hour by hour below.`"
        class="mt-3 h-80"
      >
        <VChart
          :option="option"
          autoresize
        />
      </div>
      <template #fallback>
        <USkeleton class="mt-3 h-80 w-full" />
      </template>
    </ClientOnly>
  </section>
</template>
