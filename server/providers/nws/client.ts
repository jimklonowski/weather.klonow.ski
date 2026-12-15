import type { Coordinates } from '../../../shared/types/weather'
import { isUsableObservation } from '../../../shared/utils/forecast'
import { isLikelyNwsCoverage, roundCoordinate } from '../../../shared/utils/location'
import type { AlertsProvider, ObservationProvider } from '../types'
import { cached } from '../../utils/cache'
import { fetchUpstream, UpstreamError } from '../../utils/upstream'
import { normalizeAlerts, normalizeObservation, normalizePoint, normalizeStations } from './normalize'
import type { NwsAlertsResponse, NwsObservationResponse, NwsPoint, NwsPointResponse, NwsStationsResponse } from './normalize'

const PROVIDER = 'nws'
const BASE = 'https://api.weather.gov'
const HEADERS = { Accept: 'application/geo+json' }

/** NWS accepts at most four decimals in a point. */
function pointPath(point: Coordinates): string {
  return `${roundCoordinate(point.latitude, 4)},${roundCoordinate(point.longitude, 4)}`
}

/** NWS answers 400/404 for points it does not forecast for. */
function isOutOfCoverage(error: unknown): boolean {
  return error instanceof UpstreamError && error.failure === 'rejected'
}

const WEEK = 7 * 24 * 3600

/** Grid metadata for a point; null when NWS does not cover it. Cached: it never changes. */
function getPoint(latitude: number, longitude: number): Promise<NwsPoint | null> {
  const key = `${roundCoordinate(latitude, 2)},${roundCoordinate(longitude, 2)}`
  return cached({ name: 'nws-point', key, maxAge: WEEK }, async () => {
    try {
      const raw = await fetchUpstream<NwsPointResponse>(`${BASE}/points/${pointPath({ latitude, longitude })}`, { provider: PROVIDER, headers: HEADERS })
      return normalizePoint(raw)
    }
    catch (error) {
      if (isOutOfCoverage(error)) return null
      throw error
    }
  })
}

function getStations(stationsUrl: string, origin: Coordinates) {
  const key = stationsUrl.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-')
  return cached({ name: 'nws-stations', key, maxAge: WEEK }, async () => {
    const raw = await fetchUpstream<NwsStationsResponse>(stationsUrl, { provider: PROVIDER, headers: HEADERS, query: { limit: 4 } })
    return normalizeStations(raw, origin)
  })
}

export const nwsAlerts: AlertsProvider = {
  async getAlerts(point) {
    if (!isLikelyNwsCoverage(point)) return { supported: false, value: [] }
    try {
      const raw = await fetchUpstream<NwsAlertsResponse>(`${BASE}/alerts/active`, {
        provider: PROVIDER,
        headers: HEADERS,
        query: { point: pointPath(point) }
      })
      return { supported: true, value: normalizeAlerts(raw, point, new Date()) }
    }
    catch (error) {
      if (isOutOfCoverage(error)) return { supported: false, value: [] }
      throw error
    }
  }
}

export const nwsObservations: ObservationProvider = {
  async getLatestObservation(point) {
    if (!isLikelyNwsCoverage(point)) return { supported: false, value: null }
    const grid = await getPoint(point.latitude, point.longitude)
    if (!grid?.stationsUrl) return { supported: false, value: null }

    const stations = await getStations(grid.stationsUrl, point)
    const now = new Date()
    let lastError: unknown = null

    // Nearest first; stop at the first station with a recent, usable report.
    for (const station of stations.slice(0, 3)) {
      try {
        const raw = await fetchUpstream<NwsObservationResponse>(`${BASE}/stations/${encodeURIComponent(station.id)}/observations/latest`, {
          provider: PROVIDER,
          headers: HEADERS,
          timeoutMs: 5000
        })
        const observation = normalizeObservation(raw, station)
        if (isUsableObservation(observation, now)) return { supported: true, value: observation }
      }
      catch (error) {
        lastError = error
      }
    }

    if (lastError && !isOutOfCoverage(lastError)) throw lastError
    return { supported: true, value: null }
  },

  async describePoint(point) {
    if (!isLikelyNwsCoverage(point)) return null
    const grid = await getPoint(point.latitude, point.longitude)
    if (!grid?.city) return null
    return { name: grid.city, admin1: grid.state, timezone: grid.timezone }
  }
}
