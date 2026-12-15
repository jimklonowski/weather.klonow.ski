import type { H3Event } from 'h3'
import type { WeatherBundle } from '#shared/types/api'
import type { AirQuality, AlertsResult, ObservationResult, SkyResult } from '#shared/types/weather'
import { SOURCES } from '../../providers/sources'

/** How long the page waits for an optional layer before rendering without it. */
const OPTIONAL_LAYER_BUDGET_MS = 3500

/**
 * Resolves with `fallback` if `promise` fails or takes longer than the budget. The underlying
 * request keeps running, so its result is cached for the next visitor.
 */
function withBudget<T>(event: H3Event, promise: Promise<T>, fallback: T, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), OPTIONAL_LAYER_BUDGET_MS)
  })
  const guarded = promise.catch((error: Error) => {
    console.warn(`[bundle] ${label} unavailable:`, error.message)
    return fallback
  })
  // On Workers, work still pending when the response is sent is cancelled unless registered.
  event.waitUntil(guarded)
  return Promise.race([guarded, timeout]).finally(() => clearTimeout(timer))
}

/**
 * One-request payload for a location page: the place, its forecast, and the optional layers
 * (station observation, official alerts, air quality, sky events).
 */
export default defineEventHandler(async (event): Promise<WeatherBundle> => {
  const { loc } = await validateQuery(event, locationTokenQuerySchema)

  let location: WeatherBundle['location'] | null
  try {
    location = await resolveLocation(event, loc)
  }
  catch (error) {
    throw toApiError(error)
  }
  if (!location) {
    throw apiError(404, 'That location could not be found.', { code: 'not_found', retryable: false })
  }

  const { latitude, longitude } = location
  const fetchedAt = new Date().toISOString()
  const noObservation: ObservationResult = { supported: true, status: 'unavailable', observation: null, fetchedAt }
  const noAlerts: AlertsResult = { supported: true, status: 'unavailable', alerts: [], source: SOURCES.nws, fetchedAt }

  try {
    const [forecast, observation, alerts, airQuality, sky] = await Promise.all([
      getForecast(event, latitude, longitude),
      withBudget(event, getObservation(event, latitude, longitude), noObservation, 'observation'),
      withBudget(event, getAlerts(event, latitude, longitude), noAlerts, 'alerts'),
      withBudget<AirQuality | null>(event, getAirQuality(event, latitude, longitude), null, 'air quality'),
      withBudget<SkyResult | null>(event, getSky(event, latitude, longitude), null, 'sky')
    ])

    setCacheHeaders(event, 60, CACHE_TTL.alerts.maxAge)
    return {
      // The forecast knows the point's time zone even when the geocoder does not.
      location: { ...location, timezone: location.timezone ?? forecast.timezone },
      forecast,
      observation,
      alerts,
      airQuality,
      sky
    }
  }
  catch (error) {
    throw toApiError(error)
  }
})
