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
  <UApp>
    <NuxtLayout>
      <UContainer class="py-16 text-center">
        <UIcon
          :name="notFound ? 'i-lucide-map-pin-off' : 'i-lucide-cloud-off'"
          class="mx-auto size-12 text-muted"
        />
        <p class="mt-4 text-sm font-medium text-muted">
          Error {{ error.statusCode }}
        </p>
        <h1 class="mt-1 font-display text-3xl font-semibold tracking-tight text-highlighted">
          {{ title }}
        </h1>
        <p class="mx-auto mt-3 max-w-md text-muted">
          {{ description }}
        </p>
        <UButton
          label="Go to the home page"
          icon="i-lucide-house"
          size="lg"
          class="mt-6"
          @click="goHome"
        />
      </UContainer>
    </NuxtLayout>
  </UApp>
</template>
