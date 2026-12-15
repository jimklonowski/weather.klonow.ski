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
  <header class="top-0 z-40 border-b border-default bg-default md:sticky">
    <UContainer class="flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-3 pb-2">
      <NuxtLink
        to="/"
        class="flex items-center gap-2.5 rounded-md outline-primary focus-visible:outline-2 focus-visible:outline-offset-4"
        aria-label="weather.klonow.ski home"
      >
        <AppLogo class="size-8 shrink-0" />
        <span class="font-display text-lg font-semibold tracking-tight text-highlighted">weather<span class="font-medium text-muted">.klonow.ski</span></span>
      </NuxtLink>

      <div class="order-last w-full min-w-0 md:order-0 md:w-auto md:max-w-xl md:flex-1">
        <LocationSearch />
      </div>

      <div class="ms-auto flex items-center gap-1">
        <SavedLocations />
        <SettingsPanel />
      </div>
    </UContainer>

    <UContainer>
      <nav
        aria-label="Sections"
        class="-mb-px flex gap-1 overflow-x-auto scrollbar-none"
      >
        <NuxtLink
          v-for="item in items"
          :key="item.label"
          :to="item.to"
          :aria-current="item.active ? 'page' : undefined"
          class="border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap outline-primary transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2"
          :class="item.active ? 'border-primary text-highlighted' : 'border-transparent text-muted hover:text-highlighted'"
        >
          {{ item.label }}
        </NuxtLink>
      </nav>
    </UContainer>
  </header>
</template>
