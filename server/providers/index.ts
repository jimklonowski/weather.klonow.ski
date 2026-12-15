/**
 * Provider registry: the one place that says which upstream serves which capability.
 */

import { iemRadar } from './iem/radar'
import { nwsAlerts, nwsObservations } from './nws/client'
import { openMeteoAirQuality, openMeteoForecast, openMeteoGeocoding } from './open-meteo/client'
import type { AirQualityProvider, AlertsProvider, ForecastProvider, GeocodingProvider, ObservationProvider, RadarProvider } from './types'

export const providers: {
  forecast: ForecastProvider
  geocoding: GeocodingProvider
  airQuality: AirQualityProvider
  alerts: AlertsProvider
  observations: ObservationProvider
  radar: RadarProvider
} = {
  forecast: openMeteoForecast,
  geocoding: openMeteoGeocoding,
  airQuality: openMeteoAirQuality,
  alerts: nwsAlerts,
  observations: nwsObservations,
  radar: iemRadar
}
