import type { WeatherBundle } from '#shared/types/api'
import type { AlertsResult } from '#shared/types/weather'
import { minutesSince } from '#shared/utils/time'

/** How often an open page asks for alerts again. */
const POLL_MS = 2 * 60 * 1000
/** Alerts older than this are re-checked as soon as the page is in the browser. */
const RECHECK_AFTER_MINUTES = 1.5

/**
 * Keeps the alerts for the displayed place current.
 *
 * The page bundle carries alerts when the provider answers within the server's time budget. The
 * alerts API is often slower than that on a first request for a point, so the browser asks again
 * on its own: straight after load when the bundle has none or old ones, then every two minutes
 * while the tab is visible. Alerts are the one layer where "a few minutes old" is not good enough.
 */
export function useLiveAlerts(bundle: Ref<WeatherBundle | null | undefined>) {
  const fresh = ref<AlertsResult | null>(null)
  const checking = ref(false)

  const alerts = computed<AlertsResult | null>(() => {
    const fromBundle = bundle.value?.alerts ?? null
    if (!fresh.value) return fromBundle
    if (!fromBundle) return fresh.value
    // A later failure never hides alerts that were successfully loaded.
    if (fresh.value.status !== 'ok') return fromBundle.status === 'ok' ? fromBundle : fresh.value
    if (fromBundle.status !== 'ok') return fresh.value
    return fresh.value.fetchedAt >= fromBundle.fetchedAt ? fresh.value : fromBundle
  })

  /** Set once the browser's own request has come back, whatever the outcome. */
  const settled = ref(false)

  /**
   * True until alerts have loaded or the browser's request has failed: say "checking", not
   * "failed". That includes the server-rendered page, which cannot know yet.
   */
  const pending = computed(() => !settled.value && alerts.value?.status !== 'ok')

  async function check(force = false) {
    const current = bundle.value
    if (!current || !current.alerts.supported || checking.value) return
    const known = alerts.value
    const stale = !known || known.status !== 'ok' || minutesSince(known.fetchedAt, Date.now()) > RECHECK_AFTER_MINUTES
    if (!force && !stale) return

    const { id, latitude, longitude } = current.location
    checking.value = true
    try {
      const result = await $fetch<AlertsResult>('/api/weather/alerts', { query: { lat: latitude, lon: longitude } })
      // Ignore an answer for a place the visitor has already left.
      if (bundle.value?.location.id === id) fresh.value = result
    }
    catch {
      // Leave what is shown; the next poll tries again.
    }
    finally {
      checking.value = false
      if (bundle.value?.location.id === id) settled.value = true
    }
  }

  if (import.meta.client) {
    const visibility = useDocumentVisibility()

    watch(() => bundle.value?.location.id, () => {
      fresh.value = null
      settled.value = false
    })

    onMounted(() => check())
    watch(() => bundle.value?.location.id, () => check(), { flush: 'post' })
    useIntervalFn(() => {
      if (visibility.value === 'visible') check(true)
    }, POLL_MS)
    watch(visibility, (state) => {
      if (state === 'visible') check()
    })
  }

  return { alerts, pending }
}
