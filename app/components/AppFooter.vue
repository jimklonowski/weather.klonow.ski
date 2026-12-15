<script setup lang="ts">
const sources = [
  { label: 'Open-Meteo', to: 'https://open-meteo.com/', note: 'forecast, air quality, place search (CC BY 4.0)' },
  { label: 'NOAA National Weather Service', to: 'https://www.weather.gov/', note: 'alerts and station observations' },
  { label: 'Iowa Environmental Mesonet', to: 'https://mesonet.agron.iastate.edu/', note: 'radar imagery' },
  { label: 'OpenFreeMap', to: 'https://openfreemap.org/', note: 'maps, © OpenMapTiles, data from OpenStreetMap' },
  { label: 'NOAA Space Weather Prediction Center', to: 'https://www.swpc.noaa.gov/', note: 'northern lights outlook' },
  { label: 'CelesTrak', to: 'https://celestrak.org/', note: 'space station orbit' }
]
</script>

<template>
  <footer class="mt-10 border-t border-default bg-default">
    <UContainer class="space-y-4 py-6 text-sm text-muted">
      <p class="flex items-start gap-2 text-toned">
        <UIcon
          name="i-lucide-siren"
          class="mt-0.5 size-4 shrink-0 text-warning"
        />
        <span>
          This site is not a replacement for official emergency alerts. For decisions that affect life or property, rely on
          <a
            href="https://www.weather.gov/"
            target="_blank"
            rel="noopener"
            class="font-medium text-primary underline-offset-2 hover:underline"
          >weather.gov</a>,
          NOAA Weather Radio and your local authorities.
        </span>
      </p>

      <div>
        <h2 class="font-medium text-toned">
          Data sources
        </h2>
        <ul class="mt-1.5 grid gap-x-8 gap-y-1 sm:grid-cols-2">
          <li
            v-for="source in sources"
            :key="source.label"
          >
            <a
              :href="source.to"
              target="_blank"
              rel="noopener"
              class="font-medium text-primary underline-offset-2 hover:underline"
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
          class="underline-offset-2 hover:underline"
        >Meteocons</a>.
        Sky events computed with <a
          href="https://github.com/cosinekitty/astronomy"
          target="_blank"
          rel="noopener"
          class="underline-offset-2 hover:underline"
        >Astronomy Engine</a>.
      </p>
    </UContainer>
  </footer>
</template>
