<script setup lang="ts">
const route = useRoute()
const { section, sectionPath } = useLocationNav()

const items = computed(() => [
  { label: 'Today', to: sectionPath('today'), active: section.value === 'today' },
  { label: 'Hourly', to: sectionPath('hourly'), active: section.value === 'hourly' },
  { label: '10 Day', to: sectionPath('tenday'), active: section.value === 'tenday' },
  { label: 'Radar', to: sectionPath('radar'), active: section.value === 'radar' },
  { label: 'News', to: '/news', active: route.path.startsWith('/news') }
])
</script>

<template>
  <!-- The suite's top bar (base layer): the way back to the portal, the wordmark, the reader's
       mode, and the section links under it. What is this app's own goes in its slots: the logo,
       the search as the bar's field, and the two panels as its actions. -->
  <SuiteHeader
    name="weather"
    sticky
    :nav="items"
  >
    <template #logo>
      <AppLogo class="hidden size-6 shrink-0 border border-line-accent sm:block" />
    </template>

    <LocationSearch class="md:max-w-xl" />

    <template #actions>
      <SavedLocations />
      <SettingsPanel />
    </template>
  </SuiteHeader>
</template>
