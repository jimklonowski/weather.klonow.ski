/**
 * Provider contracts. The rest of the server depends on these interfaces, not on a particular
 * upstream; swapping a provider means writing another implementation and changing `index.ts`.
 *
 * Implementations throw `UpstreamError` on failure. "This provider does not cover that point" is
 * not a failure: it is reported through `supported: false` / `null`.
 */

import type { AirQuality, Coordinates, Forecast, NewsItem, NewsProduct, Observation, RadarFrameSet, RadarWarning, WeatherAlert, WeatherLocation } from '../../shared/types/weather'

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
  /** Every active warning issued for a drawn area, with its outline, nationwide. */
  getWarnings(): Promise<RadarWarning[]>
}

/** Products written by forecasters, read for the news page. */
export interface NewsProvider {
  /** The national centers' discussions and outlooks; a product that cannot be loaded is named in `unavailable`. */
  getNationalProducts(now: Date): Promise<{ items: NewsItem[], unavailable: string[] }>
  /** The forecast office responsible for a point; null where there is none. */
  getOffice(point: Coordinates): Promise<string | null>
  /** An office's own discussion and outlook. */
  getOfficeProducts(office: string, now: Date): Promise<{ officeName: string | null, items: NewsItem[] }>
  /** The full text of a featured product; null when there is no such product or it is not one this site shows. */
  getProduct(id: string): Promise<NewsProduct | null>
}

export interface TropicalProvider {
  /** Active tropical cyclones, one item each; an empty list when the tropics are quiet. */
  getActiveStorms(): Promise<NewsItem[]>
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

/** One three-hour step of the planetary K index (geomagnetic activity, 0–9). */
export interface KpForecastStep {
  start: string
  end: string
  kp: number
  /** False for steps that have already been measured. */
  predicted: boolean
}

export interface SpaceWeatherProvider {
  /** Recent and forecast K index, oldest first. */
  getKpForecast(): Promise<KpForecastStep[]>
  /** Recent watches, warnings and alerts that reach the NOAA space weather scales, newest first. */
  getAlerts(now: Date): Promise<NewsItem[]>
}

/** A satellite's orbit at an instant, as published by a tracking service. */
export interface OrbitalElements {
  name: string
  /** When the elements were measured. Predictions degrade with distance from it. */
  epoch: string
  /** The element set as an OMM (Orbit Mean-elements Message) JSON object. */
  elements: Record<string, unknown>
}

export interface OrbitProvider {
  getSpaceStation(): Promise<OrbitalElements>
}
