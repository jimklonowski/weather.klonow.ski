<script setup lang="ts">
import { upcomingDays, upcomingHours } from '#shared/utils/forecast'
import { formatLocationName } from '#shared/utils/location'

const { data, error, refresh } = await useWeatherBundle()
throwIfLocationNotFound(error.value)

const { sectionPath } = useLocationNav()
const now = useSuiteNow()

const hours = computed(() => data.value ? upcomingHours(data.value.forecast.hourly, now.value, 24) : [])
const days = computed(() => data.value ? upcomingDays(data.value.forecast.daily, now.value, data.value.forecast.timezone, 10) : [])

useSeoMeta({
  title: () => data.value ? `${formatLocationName(data.value.location)} weather` : 'Weather',
  description: () => data.value
    ? `Current conditions, hourly and 10-day forecast for ${formatLocationName(data.value.location)}.`
    : undefined
})
</script>

<template>
  <LocationShell
    :bundle="data"
    :failed="Boolean(error)"
    heading="Today"
    @retry="refresh()"
  >
    <template #default="{ bundle, timezone, alerts }">
      <CurrentHero
        :bundle="bundle"
        :timezone="timezone"
        :now="now"
      />

      <HeadsUpList
        :bundle="bundle"
        :alerts="alerts"
        :timezone="timezone"
        :now="now"
      />

      <PrecipitationNowcast
        :minutely="bundle.forecast.minutely"
        :timezone="timezone"
        :now="now"
        :to="sectionPath('radar')"
      />

      <HourlyStrip
        :hours="hours"
        :timezone="timezone"
        :to="sectionPath('hourly')"
      />

      <div class="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
        <DailyList
          :days="days"
          :timezone="timezone"
          :now="now"
          :to="sectionPath('tenday')"
          :hourly-to="sectionPath('hourly')"
        />
        <ConditionsGrid
          :bundle="bundle"
          :timezone="timezone"
          :now="now"
        />
      </div>

      <DataFreshness
        :bundle="bundle"
        :timezone="timezone"
        :now="now"
      />
    </template>
  </LocationShell>
</template>
