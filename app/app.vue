<script setup lang="ts">
// The viewport, theme-color and status-bar tags are SuiteApp's: they follow the reader's mode.
useHead({
  titleTemplate: title => title ? `${title} · weather.klonow.ski` : 'weather.klonow.ski'
})

useSeoMeta({
  description: 'Fast, ad-free weather: current conditions, hourly and 10-day forecasts, radar and official alerts.',
  ogSiteName: 'weather.klonow.ski',
  twitterCard: 'summary'
})
</script>

<template>
  <!-- SuiteApp (base layer) is Nuxt UI's <UApp> plus the theme on <html> and the loading bar. -->
  <SuiteApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </SuiteApp>
</template>
