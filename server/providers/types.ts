/**
 * Provider contracts. The rest of the server depends on these interfaces, not on a particular
 * upstream; swapping a provider means writing another implementation and changing `index.ts`.
 *
 * Implementations throw `UpstreamError` on failure. "This provider does not cover that point" is
 * not a failure: it is reported through `supported: false` / `null`.
 */

import type { AirQuality, Coordinates, Forecast, Observation, RadarFrameSet, WeatherAlert, WeatherLocation } from '../../shared/types/weather'

export interface ForecastProvider {
  getForecast(point: Coordinates): Promise<Forecast>
}

export interface GeocodingProvider {
  search(query: string): Promise<WeatherLocation[]>
  /** Looks up a place by the id embedded in its URL token. Null when it does not exist. */
  getById(geocoderId: number): Promise<WeatherLocation | null>
}

export interface AirQualityProvider {
  getAirQuality(point: Coordinates): Promise<AirQuality>
}

export interface RegionalResult<T> {
  /** False when the provider has no coverage for the point. */
  supported: boolean
  value: T
}

export interface AlertsProvider {
  getAlerts(point: Coordinates): Promise<RegionalResult<WeatherAlert[]>>
}

export interface PlaceName {
  name: string
  admin1: string | null
  timezone: string | null
}

export interface ObservationProvider {
  getLatestObservation(point: Coordinates): Promise<RegionalResult<Observation | null>>
  /** Nearest named place for raw coordinates, where the provider can tell. */
  describePoint(point: Coordinates): Promise<PlaceName | null>
}

export interface RadarProvider {
  getFrames(): Promise<RadarFrameSet>
}
