/**
 * Provider registry: the one place that says which upstream serves which capability.
 */

import { celestrakOrbits } from './celestrak/client'
import { iemRadar } from './iem/radar'
import { nhcTropical } from './nhc/client'
import { nwsAlerts, nwsObservations, nwsProducts } from './nws/client'
import { openMeteoAirQuality, openMeteoForecast, openMeteoGeocoding } from './open-meteo/client'
import { swpcSpaceWeather } from './swpc/client'
import type {
  AirQualityProvider,
  AlertsProvider,
  ForecastProvider,
  GeocodingProvider,
  NewsProvider,
  ObservationProvider,
  OrbitProvider,
  RadarProvider,
  SpaceWeatherProvider,
  TropicalProvider
} from './types'

export const providers: {
  forecast: ForecastProvider
  geocoding: GeocodingProvider
  airQuality: AirQualityProvider
  alerts: AlertsProvider
  observations: ObservationProvider
  radar: RadarProvider
  spaceWeather: SpaceWeatherProvider
  orbits: OrbitProvider
  news: NewsProvider
  tropical: TropicalProvider
} = {
  forecast: openMeteoForecast,
  geocoding: openMeteoGeocoding,
  airQuality: openMeteoAirQuality,
  alerts: nwsAlerts,
  observations: nwsObservations,
  radar: iemRadar,
  spaceWeather: swpcSpaceWeather,
  orbits: celestrakOrbits,
  news: nwsProducts,
  tropical: nhcTropical
}
