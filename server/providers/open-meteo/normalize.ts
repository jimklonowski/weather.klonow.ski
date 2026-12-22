/**
 * Open-Meteo → normalized model. Pure functions; no I/O.
 *
 * Requests are made with `timeformat=unixtime` and metric units, so times are epoch seconds
 * (UTC) and values are already °C, km/h, hPa, mm, cm and metres.
 */

import type { AirQuality, AirQualityHour, Coordinates, DailyForecast, Forecast, HourlyForecast, MinutelyPrecipitation, WeatherLocation } from '../../../shared/types/weather'
import { conditionFromWmoCode } from '../../../shared/utils/conditions'
import { placeToken } from '../../../shared/utils/location'
import { isValidTimeZone, localDateKey, unixToIso } from '../../../shared/utils/time'
import { SOURCES } from '../sources'

type Series = (number | null)[] | undefined

export interface OpenMeteoForecastResponse {
  latitude: number
  longitude: number
  elevation?: number | null
  timezone?: string
  utc_offset_seconds?: number
  current?: Record<string, number | null | undefined>
  minutely_15?: { time: number[] } & Record<string, (number | null)[] | undefined>
  hourly?: { time: number[] } & Record<string, (number | null)[] | undefined>
  daily?: { time: number[] } & Record<string, (number | null)[] | undefined>
}

export interface OpenMeteoGeocodingResult {
  id: number
  name: string
  latitude: number
  longitude: number
  country?: string
  country_code?: string
  admin1?: string
  timezone?: string
}

export interface OpenMeteoAirQualityResponse {
  current?: Record<string, number | null | undefined>
  hourly?: { time: number[] } & Record<string, (number | null)[] | undefined>
}

function num(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function at(series: Series, index: number): number | null {
  return num(series?.[index])
}

function flag(value: number | null | undefined): boolean | null {
  return value === 1 ? true : value === 0 ? false : null
}

/** Field lists requested from the API; kept next to the code that reads them. */
export const FORECAST_FIELDS = {
  current: [
    'temperature_2m', 'relative_humidity_2m', 'apparent_temperature', 'is_day', 'precipitation',
    'weather_code', 'cloud_cover', 'pressure_msl', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m'
  ],
  hourly: [
    'temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'apparent_temperature',
    'precipitation_probability', 'precipitation', 'rain', 'showers', 'snowfall', 'weather_code', 'cloud_cover',
    'pressure_msl', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'uv_index', 'is_day'
  ],
  daily: [
    'weather_code', 'temperature_2m_max', 'temperature_2m_min', 'apparent_temperature_max',
    'apparent_temperature_min', 'sunrise', 'sunset', 'daylight_duration', 'uv_index_max',
    'precipitation_sum', 'rain_sum', 'showers_sum', 'snowfall_sum', 'precipitation_probability_max',
    'wind_speed_10m_max', 'wind_gusts_10m_max', 'wind_direction_10m_dominant'
  ],
  minutely: ['precipitation', 'snowfall']
} as const

/**
 * The API splits liquid precipitation into steady rain and convective showers. Nothing here tells
 * them apart, so they are added; null only when neither was reported.
 */
function liquid(rain: number | null, showers: number | null): number | null {
  if (rain === null && showers === null) return null
  return Math.round(((rain ?? 0) + (showers ?? 0)) * 100) / 100
}

export const AIR_QUALITY_FIELDS = [
  'us_aqi', 'european_aqi', 'pm10', 'pm2_5', 'carbon_monoxide', 'nitrogen_dioxide', 'sulphur_dioxide', 'ozone'
] as const

/** Yesterday is requested with the forecast, so today can be compared with it (daily entry only). */
export const FORECAST_PAST_DAYS = 1

/** 15-minute steps requested from the current one on: four hours, so a stale copy still reaches ahead. */
export const MINUTELY_STEPS = 16

/**
 * Where the API's 15-minute data comes from a model that resolves 15 minutes (NOAA's rapid-refresh
 * models over North America; ICON-D2 and AROME over central Europe). Everywhere else it is hourly
 * data interpolated, which would give "rain in 20 minutes" a precision it does not have, so it is
 * not requested. Boxes are drawn inside the model domains: [south, west, north, east].
 */
const NATIVE_MINUTELY_REGIONS: readonly (readonly [number, number, number, number])[] = [
  [24, -125, 50, -66.5],
  [44, -3, 57, 19]
]

export function hasNativeMinutely(point: Coordinates): boolean {
  return NATIVE_MINUTELY_REGIONS.some(([south, west, north, east]) =>
    point.latitude >= south && point.latitude <= north && point.longitude >= west && point.longitude <= east)
}

export function normalizeMinutely(minutely: OpenMeteoForecastResponse['minutely_15']): MinutelyPrecipitation[] {
  if (!minutely?.time) return []
  const steps: MinutelyPrecipitation[] = []
  minutely.time.forEach((seconds, i) => {
    const time = unixToIso(seconds)
    if (time) steps.push({ time, precipitation: at(minutely.precipitation, i), snowfall: at(minutely.snowfall, i) })
  })
  return steps
}

export function normalizeHourly(hourly: OpenMeteoForecastResponse['hourly']): HourlyForecast[] {
  if (!hourly?.time) return []
  const steps: HourlyForecast[] = []
  hourly.time.forEach((seconds, i) => {
    const time = unixToIso(seconds)
    if (!time) return
    steps.push({
      time,
      condition: conditionFromWmoCode(at(hourly.weather_code, i)),
      isDay: flag(at(hourly.is_day, i)),
      temperature: at(hourly.temperature_2m, i),
      apparentTemperature: at(hourly.apparent_temperature, i),
      humidity: at(hourly.relative_humidity_2m, i),
      dewPoint: at(hourly.dew_point_2m, i),
      precipitationProbability: at(hourly.precipitation_probability, i),
      precipitation: at(hourly.precipitation, i),
      rain: liquid(at(hourly.rain, i), at(hourly.showers, i)),
      snowfall: at(hourly.snowfall, i),
      cloudCover: at(hourly.cloud_cover, i),
      pressure: at(hourly.pressure_msl, i),
      visibility: at(hourly.visibility, i),
      windSpeed: at(hourly.wind_speed_10m, i),
      windGust: at(hourly.wind_gusts_10m, i),
      windDirection: at(hourly.wind_direction_10m, i),
      uvIndex: at(hourly.uv_index, i)
    })
  })
  return steps
}

export function normalizeDaily(daily: OpenMeteoForecastResponse['daily'], timezone: string): DailyForecast[] {
  if (!daily?.time) return []
  const days: DailyForecast[] = []
  daily.time.forEach((seconds, i) => {
    const time = unixToIso(seconds)
    if (!time) return
    days.push({
      // Daily times are the start of the local day; a few hours in keeps the date stable on DST days.
      date: localDateKey((seconds + 6 * 3600) * 1000, timezone),
      time,
      condition: conditionFromWmoCode(at(daily.weather_code, i)),
      temperatureMax: at(daily.temperature_2m_max, i),
      temperatureMin: at(daily.temperature_2m_min, i),
      apparentTemperatureMax: at(daily.apparent_temperature_max, i),
      apparentTemperatureMin: at(daily.apparent_temperature_min, i),
      sunrise: unixToIso(at(daily.sunrise, i) || null),
      sunset: unixToIso(at(daily.sunset, i) || null),
      daylightDuration: at(daily.daylight_duration, i),
      uvIndexMax: at(daily.uv_index_max, i),
      precipitationSum: at(daily.precipitation_sum, i),
      rainSum: liquid(at(daily.rain_sum, i), at(daily.showers_sum, i)),
      snowfallSum: at(daily.snowfall_sum, i),
      precipitationProbabilityMax: at(daily.precipitation_probability_max, i),
      windSpeedMax: at(daily.wind_speed_10m_max, i),
      windGustMax: at(daily.wind_gusts_10m_max, i),
      windDirectionDominant: at(daily.wind_direction_10m_dominant, i)
    })
  })
  return days
}

export function normalizeForecast(raw: OpenMeteoForecastResponse, fetchedAt: string): Forecast {
  const timezone = isValidTimeZone(raw.timezone) ? raw.timezone : 'UTC'
  const current = raw.current ?? {}
  const currentTime = unixToIso(num(current.time)) ?? fetchedAt
  // Yesterday is asked for so that today can be compared with it, and the daily entry is enough
  // for that. Its 24 hourly steps would only add weight to every page.
  const today = localDateKey(currentTime, timezone)
  const hourly = normalizeHourly(raw.hourly).filter(step => localDateKey(step.time, timezone) >= today)

  // "Current" has no dew point, visibility or UV; take them from the matching hourly step.
  const currentMs = new Date(currentTime).getTime()
  const hour = hourly.find((step) => {
    const start = new Date(step.time).getTime()
    return start <= currentMs && currentMs < start + 3600 * 1000
  })

  return {
    coordinates: { latitude: raw.latitude, longitude: raw.longitude },
    timezone,
    utcOffsetSeconds: num(raw.utc_offset_seconds) ?? 0,
    elevation: num(raw.elevation),
    current: {
      kind: 'model',
      source: SOURCES.openMeteo,
      time: currentTime,
      condition: conditionFromWmoCode(num(current.weather_code)),
      isDay: flag(num(current.is_day)),
      temperature: num(current.temperature_2m),
      apparentTemperature: num(current.apparent_temperature),
      humidity: num(current.relative_humidity_2m),
      dewPoint: hour?.dewPoint ?? null,
      pressure: num(current.pressure_msl),
      windSpeed: num(current.wind_speed_10m),
      windGust: num(current.wind_gusts_10m),
      windDirection: num(current.wind_direction_10m),
      visibility: hour?.visibility ?? null,
      cloudCover: num(current.cloud_cover),
      precipitation: num(current.precipitation),
      uvIndex: hour?.uvIndex ?? null
    },
    minutely: normalizeMinutely(raw.minutely_15),
    hourly,
    daily: normalizeDaily(raw.daily, timezone),
    source: SOURCES.openMeteo,
    fetchedAt
  }
}

export function normalizeGeocodingResult(raw: OpenMeteoGeocodingResult): WeatherLocation {
  const admin1 = raw.admin1 ?? null
  const countryCode = raw.country_code?.toUpperCase() ?? null
  return {
    id: placeToken({ name: raw.name, admin1, countryCode, geocoderId: raw.id }),
    kind: 'place',
    name: raw.name,
    admin1,
    country: raw.country ?? null,
    countryCode,
    latitude: raw.latitude,
    longitude: raw.longitude,
    timezone: isValidTimeZone(raw.timezone) ? raw.timezone : null
  }
}

export function normalizeGeocodingResults(raw: { results?: OpenMeteoGeocodingResult[] } | null | undefined): WeatherLocation[] {
  return (raw?.results ?? [])
    .filter(result => typeof result?.id === 'number' && typeof result.name === 'string'
      && Number.isFinite(result.latitude) && Number.isFinite(result.longitude))
    .map(normalizeGeocodingResult)
}

export function normalizeAirQualityHourly(hourly: OpenMeteoAirQualityResponse['hourly']): AirQualityHour[] {
  if (!hourly?.time) return []
  const steps: AirQualityHour[] = []
  hourly.time.forEach((seconds, i) => {
    const time = unixToIso(seconds)
    if (time) steps.push({ time, usAqi: at(hourly.us_aqi, i) })
  })
  return steps
}

/** How far ahead the hourly air-quality index is kept. */
const AIR_QUALITY_HOURS = 24

export function normalizeAirQuality(raw: OpenMeteoAirQualityResponse, fetchedAt: string): AirQuality {
  const current = raw.current ?? {}
  const from = new Date(unixToIso(num(current.time)) ?? fetchedAt).getTime()
  const until = from + AIR_QUALITY_HOURS * 3600 * 1000
  return {
    kind: 'model',
    source: SOURCES.openMeteoAirQuality,
    time: unixToIso(num(current.time)) ?? fetchedAt,
    usAqi: num(current.us_aqi),
    europeanAqi: num(current.european_aqi),
    pm25: num(current.pm2_5),
    pm10: num(current.pm10),
    ozone: num(current.ozone),
    nitrogenDioxide: num(current.nitrogen_dioxide),
    sulphurDioxide: num(current.sulphur_dioxide),
    carbonMonoxide: num(current.carbon_monoxide),
    hourly: normalizeAirQualityHourly(raw.hourly).filter((step) => {
      const time = new Date(step.time).getTime()
      return time >= from && time <= until
    }),
    fetchedAt
  }
}
