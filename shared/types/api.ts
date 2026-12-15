import type { AirQuality, AlertsResult, Forecast, ObservationResult, SkyResult, WeatherLocation } from './weather'

/**
 * Everything a location page needs, in one response.
 *
 * `location` and `forecast` are required: without them the request fails. The other layers are
 * optional and report their own availability, so a slow or failing provider never blocks the
 * forecast.
 */
export interface WeatherBundle {
  location: WeatherLocation
  forecast: Forecast
  observation: ObservationResult
  alerts: AlertsResult
  airQuality: AirQuality | null
  /** Eclipses, meteor showers, aurora and the like. Null when it could not be worked out in time. */
  sky: SkyResult | null
}
