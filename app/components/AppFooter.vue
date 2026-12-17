<script setup lang="ts">
const sources = [
  { label: 'Open-Meteo', to: 'https://open-meteo.com/', note: 'forecast, air quality, place search (CC BY 4.0)' },
  { label: 'NOAA National Weather Service', to: 'https://www.weather.gov/', note: 'alerts, station observations, forecast discussions' },
  { label: 'Iowa Environmental Mesonet', to: 'https://mesonet.agron.iastate.edu/', note: 'radar imagery' },
  { label: 'OpenFreeMap', to: 'https://openfreemap.org/', note: 'maps, © OpenMapTiles, data from OpenStreetMap' },
  { label: 'NOAA Space Weather Prediction Center', to: 'https://www.swpc.noaa.gov/', note: 'northern lights outlook, space weather alerts' },
  { label: 'NOAA National Hurricane Center', to: 'https://www.nhc.noaa.gov/', note: 'active tropical cyclones' },
  { label: 'CelesTrak', to: 'https://celestrak.org/', note: 'space station orbit' }
]

const LINK = 'text-muted underline-offset-2 transition-colors hover:text-accent hover:underline'
</script>

<template>
  <!-- The suite's bottom bar (base layer): its surface, rule, type size and side margins. -->
  <SuiteFooter class="mt-8">
    <div class="flex flex-col gap-4 py-1.5">
      <p class="flex items-start gap-2 text-small text-dim">
        <UIcon
          name="i-lucide-siren"
          class="mt-1 size-3.5 shrink-0 text-warn"
        />
        <span>
          This site is not a replacement for official emergency alerts. For decisions that affect life or property, rely on
          <a
            href="https://www.weather.gov/"
            target="_blank"
            rel="noopener"
            class="text-accent underline-offset-2 hover:underline"
          >weather.gov</a>,
          NOAA Weather Radio and your local authorities.
        </span>
      </p>

      <div class="flex flex-col gap-1.5">
        <TuiHeader
          as="h2"
          label="Data sources"
          fill
        />
        <ul class="grid gap-x-8 gap-y-0.5 sm:grid-cols-2 xl:grid-cols-3">
          <li
            v-for="source in sources"
            :key="source.label"
          >
            <a
              :href="source.to"
              target="_blank"
              rel="noopener"
              :class="LINK"
            >{{ source.label }}</a>
            <span> · {{ source.note }}</span>
          </li>
        </ul>
      </div>

      <p>
        No ads, no tracking, no account. Your settings and saved places stay in this browser.
        Weather icons by <a
          href="https://github.com/basmilius/weather-icons"
          target="_blank"
          rel="noopener"
          :class="LINK"
        >Meteocons</a>.
        Sky events computed with <a
          href="https://github.com/cosinekitty/astronomy"
          target="_blank"
          rel="noopener"
          :class="LINK"
        >Astronomy Engine</a>.
      </p>
    </div>
  </SuiteFooter>
</template>
