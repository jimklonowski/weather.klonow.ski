import type {
  OpenMeteoAirQualityResponse,
  OpenMeteoForecastResponse,
  OpenMeteoGeocodingResult
} from '../../server/providers/open-meteo/normalize'

/** Epoch seconds, as the API returns with `timeformat=unixtime`. */
const t = (iso: string) => Date.parse(iso) / 1000

/**
 * Trimmed forecast response for Chicago in the shape api.open-meteo.com/v1/forecast returns.
 * Deliberate gaps: a null in the temperature series, no `snowfall` series at all, a null daily
 * low, and 0 for a sunrise/sunset the API could not compute.
 */
export const forecastResponse: OpenMeteoForecastResponse = {
  latitude: 41.85,
  longitude: -87.65,
  elevation: 179,
  timezone: 'America/Chicago',
  utc_offset_seconds: -21600,
  current: {
    time: t('2026-12-14T20:45:00Z'),
    interval: 900,
    temperature_2m: 1.2,
    relative_humidity_2m: 80,
    apparent_temperature: -3.4,
    is_day: 1,
    precipitation: 0.2,
    weather_code: 71,
    cloud_cover: 100,
    pressure_msl: 1014.6,
    wind_speed_10m: 21.6,
    wind_direction_10m: 290,
    wind_gusts_10m: 38.2
  },
  // 15-minute steps are labelled with the end of the period they cover.
  minutely_15: {
    time: [t('2026-12-14T20:45:00Z'), t('2026-12-14T21:00:00Z'), t('2026-12-14T21:15:00Z')],
    precipitation: [0, 0.3, null],
    snowfall: [0, 0.21, null]
  },
  hourly: {
    time: [t('2026-12-14T19:00:00Z'), t('2026-12-14T20:00:00Z'), t('2026-12-14T21:00:00Z')],
    temperature_2m: [1.5, 1.2, null],
    relative_humidity_2m: [78, 80, 83],
    dew_point_2m: [-1.9, -1.8, -1.6],
    apparent_temperature: [-3, -3.4, -4.1],
    precipitation_probability: [35, 60, 75],
    precipitation: [0, 0.2, 0.6],
    // Steady rain and showers arrive apart; the last hour has neither.
    rain: [0, 0.1, null],
    showers: [0, 0.2, null],
    weather_code: [3, 71, 73],
    cloud_cover: [95, 100, 100],
    pressure_msl: [1015.1, 1014.6, 1014],
    visibility: [16000, 6400, 3200],
    wind_speed_10m: [20.1, 21.6, 23],
    wind_direction_10m: [285, 290, 295],
    wind_gusts_10m: [36, 38.2, 41],
    uv_index: [0.9, 0.4, 0],
    is_day: [1, 1, 0]
  },
  daily: {
    time: [t('2026-12-14T06:00:00Z'), t('2026-12-15T06:00:00Z')],
    weather_code: [71, 3],
    temperature_2m_max: [2.1, 4],
    temperature_2m_min: [-3.2, null],
    apparent_temperature_max: [-1.5, 0.5],
    apparent_temperature_min: [-8.9, -6],
    sunrise: [t('2026-12-14T13:10:00Z'), 0],
    sunset: [t('2026-12-14T22:20:00Z'), 0],
    daylight_duration: [32940, 32920],
    uv_index_max: [1.4, 1.6],
    precipitation_sum: [3.8, 0],
    rain_sum: [0.4, 0],
    showers_sum: [null, 0],
    snowfall_sum: [4.2, 0],
    precipitation_probability_max: [75, 10],
    wind_speed_10m_max: [28, 18],
    wind_gusts_10m_max: [48, 30],
    wind_direction_10m_dominant: [290, 250]
  }
}

export const geocodingResponse: { results: OpenMeteoGeocodingResult[] } = {
  results: [
    {
      id: 4887398,
      name: 'Chicago',
      latitude: 41.85003,
      longitude: -87.65005,
      country: 'United States',
      country_code: 'us',
      admin1: 'Illinois',
      timezone: 'America/Chicago'
    },
    {
      id: 2988507,
      name: 'Paris',
      latitude: 48.85341,
      longitude: 2.3488,
      country: 'France',
      country_code: 'FR',
      admin1: 'Île-de-France Region',
      timezone: 'Not/AZone'
    },
    // A bare entry: no region, country or zone.
    { id: 999, name: 'Nowhere', latitude: 0, longitude: 0 },
    // Unusable: no position.
    { id: 1000, name: 'Broken', latitude: Number.NaN, longitude: 10 }
  ]
}

export const airQualityResponse: OpenMeteoAirQualityResponse = {
  current: {
    time: t('2026-12-14T20:00:00Z'),
    interval: 3600,
    us_aqi: 42,
    european_aqi: 31,
    pm10: 14.2,
    pm2_5: 9.8,
    carbon_monoxide: 240,
    nitrogen_dioxide: 22.5,
    sulphur_dioxide: null,
    ozone: 48
  },
  // The hour before "current" and one more than a day ahead are outside what is kept.
  hourly: {
    time: [t('2026-12-14T19:00:00Z'), t('2026-12-14T20:00:00Z'), t('2026-12-14T21:00:00Z'), t('2026-12-14T22:00:00Z'), t('2026-12-15T21:00:00Z')],
    us_aqi: [40, 42, 55, null, 70]
  }
}
