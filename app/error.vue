<script setup lang="ts">
import type { NuxtError } from '#app'

const props = defineProps<{ error: NuxtError }>()

const route = useRoute()
const locations = useLocationsStore()

const notFound = computed(() => props.error.statusCode === 404)
const title = computed(() => notFound.value ? 'That page could not be found' : 'Something went wrong')
const description = computed(() => notFound.value
  ? 'The place or page in this link does not exist. Search for a place above, or start again from the home page.'
  : 'The page failed to load. Try again in a moment.')

// If the remembered place is the one that cannot be found, forget it: otherwise the home page
// would send the visitor straight back here.
if (notFound.value && locations.lastLocationId && String(route.params.loc ?? '') === locations.lastLocationId) {
  locations.lastLocationId = null
}

useHead({
  titleTemplate: value => value ? `${value} · weather.klonow.ski` : 'weather.klonow.ski',
  title
})

function goHome() {
  return clearError({ redirect: '/' })
}
</script>

<template>
  <!-- The suite's error page (base layer) restated inside this app's layout, so the search in the
       header is still there to recover with. -->
  <SuiteApp>
    <NuxtLayout>
      <UContainer class="flex max-w-xl flex-col items-start gap-4 py-12 sm:py-16">
        <TuiHeader
          label="Error"
          fill
          class="w-full"
        />
        <p class="num-display text-giant leading-none">
          {{ error.statusCode }}
        </p>
        <h1 class="num-display text-head leading-tight">
          {{ title }}
        </h1>
        <p class="text-dim">
          {{ description }}
        </p>
        <button
          type="button"
          class="tui-btn tui-btn-accent"
          @click="goHome"
        >
          ← home
        </button>
      </UContainer>
    </NuxtLayout>
  </SuiteApp>
</template>
