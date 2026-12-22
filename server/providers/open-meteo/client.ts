import type { AirQualityProvider, ForecastProvider, GeocodingProvider } from '../types'
import { fetchUpstream, UpstreamError } from '../../utils/upstream'
import {
  AIR_QUALITY_FIELDS,
  FORECAST_FIELDS,
  FORECAST_PAST_DAYS,
  MINUTELY_STEPS,
  hasNativeMinutely,
  normalizeAirQuality,
  normalizeForecast,
  normalizeGeocodingResult,
  normalizeGeocodingResults
} from './normalize'
import type { OpenMeteoAirQualityResponse, OpenMeteoForecastResponse, OpenMeteoGeocodingResult } from './normalize'

const PROVIDER = 'open-meteo'

/** With an API key the commercial hosts are used; otherwise the free, non-commercial ones. */
function endpoint(service: 'api' | 'geocoding-api' | 'air-quality-api'): { base: string, auth: Record<string, string> } {
  const { openMeteoApiKey } = useRuntimeConfig()
  return openMeteoApiKey
    ? { base: `https://customer-${service}.open-meteo.com/v1`, auth: { apikey: openMeteoApiKey } }
    : { base: `https://${service}.open-meteo.com/v1`, auth: {} }
}

export const openMeteoForecast: ForecastProvider = {
  async getForecast(point) {
    const { base, auth } = endpoint('api')
    const raw = await fetchUpstream<OpenMeteoForecastResponse>(`${base}/forecast`, {
      provider: PROVIDER,
      query: {
        latitude: point.latitude,
        longitude: point.longitude,
        timezone: 'auto',
        timeformat: 'unixtime',
        forecast_days: 10,
        past_days: FORECAST_PAST_DAYS,
        current: FORECAST_FIELDS.current.join(','),
        hourly: FORECAST_FIELDS.hourly.join(','),
        daily: FORECAST_FIELDS.daily.join(','),
        ...(hasNativeMinutely(point) ? { minutely_15: FORECAST_FIELDS.minutely.join(','), forecast_minutely_15: MINUTELY_STEPS } : {}),
        ...auth
      }
    })
    return normalizeForecast(raw, new Date().toISOString())
  }
}

export const openMeteoGeocoding: GeocodingProvider = {
  async search(query) {
    const { base, auth } = endpoint('geocoding-api')
    const raw = await fetchUpstream<{ results?: OpenMeteoGeocodingResult[] }>(`${base}/search`, {
      provider: PROVIDER,
      query: { name: query, count: 8, language: 'en', format: 'json', ...auth }
    })
    return normalizeGeocodingResults(raw)
  },

  async getById(geocoderId) {
    const { base, auth } = endpoint('geocoding-api')
    try {
      const raw = await fetchUpstream<OpenMeteoGeocodingResult>(`${base}/get`, {
        provider: PROVIDER,
        query: { id: geocoderId, language: 'en', format: 'json', ...auth }
      })
      return typeof raw?.id === 'number' ? normalizeGeocodingResult(raw) : null
    }
    catch (error) {
      // An unknown id is answered with 404/400: that is "no such place", not an outage.
      if (error instanceof UpstreamError && error.failure === 'rejected') return null
      throw error
    }
  }
}

export const openMeteoAirQuality: AirQualityProvider = {
  async getAirQuality(point) {
    const { base, auth } = endpoint('air-quality-api')
    const raw = await fetchUpstream<OpenMeteoAirQualityResponse>(`${base}/air-quality`, {
      provider: PROVIDER,
      query: {
        latitude: point.latitude,
        longitude: point.longitude,
        timezone: 'auto',
        timeformat: 'unixtime',
        current: AIR_QUALITY_FIELDS.join(','),
        hourly: 'us_aqi',
        forecast_days: 2,
        ...auth
      }
    })
    return normalizeAirQuality(raw, new Date().toISOString())
  }
}
