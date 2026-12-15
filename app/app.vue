<script setup lang="ts">
useHead({
  titleTemplate: title => title ? `${title} · weather.klonow.ski` : 'weather.klonow.ski',
  meta: [
    { name: 'viewport', content: 'width=device-width, initial-scale=1' },
    { name: 'theme-color', content: '#0a1322', media: '(prefers-color-scheme: dark)' },
    { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' }
  ]
})

useSeoMeta({
  description: 'Fast, ad-free weather: current conditions, hourly and 10-day forecasts, radar and official alerts.',
  ogSiteName: 'weather.klonow.ski',
  twitterCard: 'summary'
})
</script>

<template>
  <UApp>
    <NuxtLoadingIndicator color="var(--ui-primary)" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
