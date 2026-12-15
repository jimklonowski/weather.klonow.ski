import type { WeatherBundle } from '#shared/types/api'

/** How long a loaded bundle is reused when moving between Today / Hourly / 10 Day. */
const REUSE_MS = 5 * 60 * 1000
/** Background refresh while a page stays open. */
const REFRESH_MS = 10 * 60 * 1000

/**
 * Loads the weather bundle for the location in the current route.
 *
 * Server-rendered on first load. On client navigation between sections of the same location the
 * already-loaded data is reused instead of refetched.
 */
export function useWeatherBundle() {
  const route = useRoute()
  const token = computed(() => String(route.params.loc ?? ''))
  const loadedAt = useState<Record<string, number>>('wx-bundle-loaded', () => ({}))

  const result = useFetch<WeatherBundle>('/api/weather/bundle', {
    key: computed(() => `weather-bundle:${token.value}`),
    query: { loc: token },
    onResponse({ response }) {
      if (response.ok) loadedAt.value[`weather-bundle:${token.value}`] = Date.now()
    },
    getCachedData(key, nuxtApp, context) {
      if (context.cause === 'refresh:manual' || context.cause === 'refresh:hook') return undefined
      const cached = nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]
      if (!cached) return undefined
      // During hydration the payload is by definition current.
      if (nuxtApp.isHydrating) return cached
      const at = loadedAt.value[key]
      return at && Date.now() - at < REUSE_MS ? cached : undefined
    }
  })

  if (import.meta.client) {
    const visibility = useDocumentVisibility()
    const { pause, resume } = useIntervalFn(() => result.refresh(), REFRESH_MS, { immediate: false })
    onMounted(resume)
    // Catch up after the tab has been in the background.
    watch(visibility, (state) => {
      if (state !== 'visible') return pause()
      resume()
      const at = loadedAt.value[`weather-bundle:${token.value}`]
      if (!at || Date.now() - at > REFRESH_MS) result.refresh()
    })
  }

  return result
}

/**
 * A missing location is a 404 page; any other failure is left for the page to show inline with a
 * retry, because it is usually a passing upstream problem.
 */
export function throwIfLocationNotFound(error: { statusCode?: number } | null | undefined): void {
  if (error?.statusCode === 404 || error?.statusCode === 400) {
    // `fatal` is what swaps in the error page during client navigation. On the server any thrown
    // error already does that, and marking it fatal there only logs every 404 as a crash.
    throw createError({ statusCode: 404, statusMessage: 'Location not found', fatal: import.meta.client })
  }
}
