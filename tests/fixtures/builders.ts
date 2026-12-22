import type { AirQuality, CurrentConditions, DailyForecast, Forecast, HourlyForecast, Observation } from '../../shared/types/weather'

const SOURCE = { id: 'test', name: 'Test', url: 'https://example.test/' }

/** One hourly step with unremarkable values; override what a test cares about. */
export function hourlyStep(time: string, overrides: Partial<HourlyForecast> = {}): HourlyForecast {
  return {
    time,
    condition: 'cloudy',
    isDay: true,
    temperature: 5,
    apparentTemperature: 2,
    humidity: 70,
    dewPoint: 0,
    precipitationProbability: 10,
    precipitation: 0,
    rain: 0,
    snowfall: 0,
    cloudCover: 80,
    pressure: 1015,
    visibility: 16000,
    windSpeed: 15,
    windGust: 25,
    windDirection: 270,
    uvIndex: 1,
    ...overrides
  }
}

/** `count` consecutive hourly steps starting at `start` (ISO-8601 UTC). */
export function hourlySeries(start: string, count: number, each: (index: number) => Partial<HourlyForecast> = () => ({})): HourlyForecast[] {
  const startMs = Date.parse(start)
  return Array.from({ length: count }, (_, index) =>
    hourlyStep(new Date(startMs + index * 3600 * 1000).toISOString(), each(index)))
}

export function dailyStep(date: string, overrides: Partial<DailyForecast> = {}): DailyForecast {
  return {
    date,
    time: `${date}T06:00:00.000Z`,
    condition: 'partly-cloudy',
    temperatureMax: 8,
    temperatureMin: -1,
    apparentTemperatureMax: 5,
    apparentTemperatureMin: -5,
    sunrise: `${date}T13:10:00.000Z`,
    sunset: `${date}T22:20:00.000Z`,
    daylightDuration: 33000,
    uvIndexMax: 2,
    precipitationSum: 0,
    rainSum: 0,
    snowfallSum: 0,
    precipitationProbabilityMax: 10,
    windSpeedMax: 20,
    windGustMax: 35,
    windDirectionDominant: 270,
    ...overrides
  }
}

export function modelConditions(overrides: Partial<CurrentConditions> = {}): CurrentConditions {
  return {
    kind: 'model',
    source: SOURCE,
    time: '2026-12-14T20:00:00.000Z',
    condition: 'cloudy',
    isDay: true,
    temperature: 4,
    apparentTemperature: 1,
    humidity: 72,
    dewPoint: -1,
    pressure: 1016,
    windSpeed: 18,
    windGust: 30,
    windDirection: 280,
    visibility: 16000,
    cloudCover: 90,
    precipitation: 0,
    uvIndex: 1.2,
    ...overrides
  }
}

/** `count` consecutive local days starting at `start` (`YYYY-MM-DD`). */
export function dailySeries(start: string, count: number, each: (index: number) => Partial<DailyForecast> = () => ({})): DailyForecast[] {
  const startMs = Date.parse(`${start}T00:00:00Z`)
  return Array.from({ length: count }, (_, index) =>
    dailyStep(new Date(startMs + index * 24 * 3600 * 1000).toISOString().slice(0, 10), each(index)))
}

/** A forecast for Chicago around the given steps. */
export function forecastOf(hourly: HourlyForecast[], daily: DailyForecast[], overrides: Partial<Forecast> = {}): Forecast {
  return {
    coordinates: { latitude: 41.85, longitude: -87.65 },
    timezone: 'America/Chicago',
    utcOffsetSeconds: -21600,
    elevation: 179,
    current: modelConditions(),
    minutely: [],
    hourly,
    daily,
    source: SOURCE,
    fetchedAt: '2026-12-14T16:00:00.000Z',
    ...overrides
  }
}

export function airQuality(overrides: Partial<AirQuality> = {}): AirQuality {
  return {
    kind: 'model',
    time: '2026-12-14T16:00:00.000Z',
    usAqi: 40,
    europeanAqi: 30,
    pm25: 8,
    pm10: 12,
    ozone: 50,
    nitrogenDioxide: 20,
    sulphurDioxide: 2,
    carbonMonoxide: 200,
    hourly: [],
    source: SOURCE,
    fetchedAt: '2026-12-14T16:00:00.000Z',
    ...overrides
  }
}

export function stationObservation(overrides: Partial<Observation> = {}): Observation {
  return {
    kind: 'observation',
    source: SOURCE,
    station: { id: 'KMDW', name: 'Chicago Midway Airport', latitude: 41.78, longitude: -87.76, distanceKm: 12.1 },
    time: '2026-12-14T19:53:00.000Z',
    condition: 'snow',
    isDay: true,
    temperature: 1.1,
    apparentTemperature: -3.5,
    humidity: 85,
    dewPoint: -1.1,
    pressure: 1014.2,
    windSpeed: 22.3,
    windGust: null,
    windDirection: 290,
    visibility: 4800,
    cloudCover: null,
    precipitation: null,
    uvIndex: null,
    ...overrides
  }
}
