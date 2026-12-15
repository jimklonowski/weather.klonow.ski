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
  <header class="top-0 z-40 border-b border-line bg-bg md:sticky">
    <!-- One row from `md` up. On a phone: the way back to the suite, the wordmark and the reader's
         mode on the first row, then the search with the two panels beside it. `order` does the
         reshuffle, so the tab order stays the document's at every width. -->
    <UContainer class="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 py-2.5 md:flex-nowrap">
      <SuiteSwitcher class="order-1" />
      <NuxtLink
        to="/"
        class="group order-2 mr-auto flex items-center gap-2.5 md:mr-0"
        aria-label="weather.klonow.ski home"
      >
        <AppLogo class="hidden size-6 shrink-0 border border-line-accent sm:block" />
        <span class="num-display text-title leading-none transition-colors group-hover:text-accent sm:text-stat">weather<span class="text-muted max-[23.5rem]:hidden">.klonow.ski</span></span>
      </NuxtLink>

      <LocationSearch class="order-4 min-w-0 flex-1 basis-40 md:order-3 md:max-w-xl" />

      <div class="order-5 flex items-center gap-1.5 md:order-4 md:ml-auto">
        <SavedLocations />
        <SettingsPanel />
      </div>

      <SuiteModeToggle class="order-3 md:order-5" />
    </UContainer>

    <nav
      aria-label="Sections"
      class="border-t border-line-soft bg-status"
    >
      <UContainer class="flex gap-1 overflow-x-auto scrollbar-none py-1.5">
        <NuxtLink
          v-for="item in items"
          :key="item.label"
          :to="item.to"
          :aria-current="item.active ? 'page' : undefined"
          class="tap shrink-0 border px-2.5 py-1.5 text-meta font-medium tracking-[0.08em] whitespace-nowrap uppercase transition-colors"
          :class="item.active ? 'border-line-accent bg-nav-active text-accent' : 'border-transparent text-nav-idle hover:text-accent'"
        >
          {{ item.label }}
        </NuxtLink>
      </UContainer>
    </nav>
  </header>
</template>
