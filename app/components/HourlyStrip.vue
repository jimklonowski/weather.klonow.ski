<script setup lang="ts">
import type { HourlyForecast } from '#shared/types/weather'
import { conditionLabel } from '#shared/utils/conditions'

const props = defineProps<{
  hours: HourlyForecast[]
  timezone: string
  /** Link to the full hourly page. */
  to?: string
}>()

const format = useWeatherFormat()
const panelId = useId()

/** The hour whose detail is open below the strip. It closes by itself once that hour has passed. */
const selected = ref<string | null>(null)
const selectedHour = computed(() => props.hours.find(hour => hour.time === selected.value) ?? null)

function toggle(time: string) {
  selected.value = selected.value === time ? null : time
}
</script>

<template>
  <section class="flex flex-col gap-2.5">
    <TuiHeader
      as="h2"
      label="Hourly"
      fill
    >
      <NuxtLink
        v-if="to"
        :to="to"
        class="tap text-meta text-accent transition-colors hover:text-accent-hover"
      >
        all hours →
      </NuxtLink>
    </TuiHeader>

    <div v-if="hours.length">
      <ol
        class="flex divide-x divide-line-soft overflow-x-auto border border-line bg-raised"
        aria-label="Hourly forecast"
      >
        <li
          v-for="(hour, index) in hours"
          :key="hour.time"
          class="flex min-w-16 flex-1"
          :class="{ 'bg-nav-active': index === 0 }"
        >
          <button
            type="button"
            class="flex w-full cursor-pointer flex-col items-center gap-1 border-b-2 px-2 pt-3 pb-2.5 transition-colors hover:bg-row-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
            :class="selected === hour.time ? 'border-accent bg-row-hover' : 'border-transparent'"
            :aria-expanded="selected === hour.time"
            :aria-controls="selected === hour.time ? panelId : undefined"
            @click="toggle(hour.time)"
          >
            <span
              class="text-meta whitespace-nowrap"
              :class="index === 0 ? 'font-medium tracking-[0.14em] text-accent uppercase' : 'text-muted'"
            >{{ index === 0 ? 'Now' : format.hour(hour.time, timezone) }}</span>
            <WeatherIcon
              :condition="hour.condition"
              :is-day="hour.isDay"
              class="size-8"
            />
            <span class="num-display text-stat leading-tight">{{ format.temperature(hour.temperature) }}</span>
            <span
              class="flex items-center gap-0.5 text-meta"
              :class="(hour.precipitationProbability ?? 0) >= 20 ? 'text-accent' : 'text-faint'"
            >
              <UIcon
                name="i-lucide-droplet"
                class="size-3"
              />
              {{ format.percent(hour.precipitationProbability) }}
            </span>
          </button>
        </li>
      </ol>
      <div
        v-if="selectedHour"
        :id="panelId"
        class="border-x border-b border-line bg-inset px-3.5 py-4 sm:px-5"
      >
        <p class="mb-3 text-body">
          <span class="text-hi">{{ format.hour(selectedHour.time, timezone) }}</span>
          · {{ conditionLabel(selectedHour.condition, selectedHour.isDay) }}
        </p>
        <HourDetail :hour="selectedHour" />
      </div>
    </div>
    <p
      v-else
      class="border border-dashed border-line-input p-4 text-small text-muted"
    >
      Hourly data is not available for this location right now.
    </p>
  </section>
</template>
