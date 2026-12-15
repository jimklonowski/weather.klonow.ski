/**
 * Normalized weather data model.
 *
 * Everything the app renders is expressed in these types. Provider adapters (server/providers)
 * translate upstream responses into them; UI code never sees a provider field name.
 *
 * Conventions:
 *  - Units are fixed: °C, km/h, hPa, mm (liquid), cm (snow), metres, percent.
 *  - Timestamps are ISO-8601 UTC strings.
 *  - A value the provider did not supply is `null`.
 */

export interface Coordinates {
  latitude: number
  longitude: number
}

/** Who produced a piece of data, for attribution. */
export interface DataSource {
  id: string
  name: string
  url: string
  license?: string
}

/** Whether a value was measured or computed by a forecast model. */
export type DataKind = 'observation' | 'model'

export interface WeatherLocation extends Coordinates {
  /** URL token: `chicago-illinois-us-g4887398` or `41.85,-87.65`. */
  id: string
  name: string
  /** State, province or region. */
  admin1: string | null
  country: string | null
  countryCode: string | null
  /** IANA time zone, when the geocoder knows it. The forecast always carries one. */
  timezone: string | null
  /** How the location was identified. */
  kind: 'place' | 'coordinates'
}

export type ConditionCode
  = | 'clear'
    | 'mostly-clear'
    | 'partly-cloudy'
    | 'cloudy'
    | 'fog'
    | 'drizzle'
    | 'freezing-drizzle'
    | 'rain'
    | 'heavy-rain'
    | 'freezing-rain'
    | 'sleet'
    | 'snow'
    | 'heavy-snow'
    | 'rain-showers'
    | 'snow-showers'
    | 'thunderstorm'
    | 'thunderstorm-hail'
    | 'unknown'

/** Instantaneous conditions; shared by model "current" output and station observations. */
export interface ConditionValues {
  /** Valid time of the values. */
  time: string
  condition: ConditionCode
  isDay: boolean | null
  temperature: number | null
  apparentTemperature: number | null
  humidity: number | null
  dewPoint: number | null
  /** Mean sea-level pressure, hPa. */
  pressure: number | null
  windSpeed: number | null
  windGust: number | null
  /** Direction the wind blows from, degrees clockwise from north. */
  windDirection: number | null
  /** Metres. */
  visibility: number | null
  cloudCover: number | null
  /** Liquid-equivalent precipitation over the preceding hour, mm. */
  precipitation: number | null
  uvIndex: number | null
}

export interface CurrentConditions extends ConditionValues {
  kind: DataKind
  source: DataSource
}

export interface WeatherStation extends Coordinates {
  id: string
  name: string
  /** Distance from the requested point, km. */
  distanceKm: number | null
}

export interface Observation extends CurrentConditions {
  kind: 'observation'
  station: WeatherStation
}

export interface ObservationResult {
  /** False when the provider does not cover this point. */
  supported: boolean
  /** `unavailable` = covered, but the provider failed or had no usable report. */
  status: 'ok' | 'unavailable'
  observation: Observation | null
  fetchedAt: string
}

export interface HourlyForecast {
  time: string
  condition: ConditionCode
  isDay: boolean | null
  temperature: number | null
  apparentTemperature: number | null
  humidity: number | null
  dewPoint: number | null
  precipitationProbability: number | null
  precipitation: number | null
  snowfall: number | null
  cloudCover: number | null
  pressure: number | null
  visibility: number | null
  windSpeed: number | null
  windGust: number | null
  windDirection: number | null
  uvIndex: number | null
}

export interface DailyForecast {
  /** Calendar date in the location's time zone, `YYYY-MM-DD`. */
  date: string
  /** Start of that local day. */
  time: string
  condition: ConditionCode
  temperatureMax: number | null
  temperatureMin: number | null
  apparentTemperatureMax: number | null
  apparentTemperatureMin: number | null
  sunrise: string | null
  sunset: string | null
  /** Seconds. */
  daylightDuration: number | null
  uvIndexMax: number | null
  precipitationSum: number | null
  snowfallSum: number | null
  precipitationProbabilityMax: number | null
  windSpeedMax: number | null
  windGustMax: number | null
  windDirectionDominant: number | null
}

export interface Forecast {
  coordinates: Coordinates
  /** IANA time zone of the forecast point. */
  timezone: string
  utcOffsetSeconds: number
  elevation: number | null
  /** Model-derived conditions for the current time step. */
  current: CurrentConditions
  hourly: HourlyForecast[]
  daily: DailyForecast[]
  source: DataSource
  /** When this server fetched the data from the provider. */
  fetchedAt: string
}

export type AlertSeverity = 'extreme' | 'severe' | 'moderate' | 'minor' | 'unknown'

export interface WeatherAlert {
  id: string
  event: string
  headline: string | null
  description: string | null
  instruction: string | null
  severity: AlertSeverity
  urgency: string | null
  certainty: string | null
  effective: string | null
  onset: string | null
  expires: string | null
  ends: string | null
  sender: string | null
  areaDescription: string | null
  /** Link to the official alert. */
  url: string | null
}

export interface AlertsResult {
  supported: boolean
  status: 'ok' | 'unavailable'
  alerts: WeatherAlert[]
  source: DataSource
  fetchedAt: string
}

export interface AirQuality {
  kind: DataKind
  time: string
  usAqi: number | null
  europeanAqi: number | null
  /** Concentrations in µg/m³. */
  pm25: number | null
  pm10: number | null
  ozone: number | null
  nitrogenDioxide: number | null
  sulphurDioxide: number | null
  carbonMonoxide: number | null
  source: DataSource
  fetchedAt: string
}

export interface RadarFrame {
  /** `observed` = radar measurement; `forecast` = model simulation. Never mixed in one loop. */
  kind: 'observed' | 'forecast'
  /** Valid time. Null for forecast frames whose model run time is not published. */
  time: string | null
  /** Minutes after the model run, for forecast frames. */
  leadMinutes: number | null
  /** XYZ raster tile template. */
  tileUrl: string
}

export interface RadarFrameSet {
  observed: RadarFrame[]
  forecast: RadarFrame[]
  /** Caveat to show with the forecast frames. */
  forecastNote: string | null
  observedSource: DataSource
  forecastSource: DataSource
  /** [west, south, east, north] */
  coverage: [number, number, number, number]
  fetchedAt: string
}

/** Error payload returned in `data` by every API route. */
export interface ApiErrorData {
  code: 'invalid_input' | 'not_found' | 'unsupported_region' | 'upstream_unavailable' | 'upstream_timeout' | 'rate_limited' | 'internal'
  retryable: boolean
}
