import { describe, expect, it } from 'vitest'
import {
  hasNativeMinutely,
  normalizeAirQuality,
  normalizeDaily,
  normalizeForecast,
  normalizeGeocodingResults
} from '../../server/providers/open-meteo/normalize'
import { airQualityResponse, forecastResponse, geocodingResponse } from '../fixtures/open-meteo'

const FETCHED_AT = '2026-12-14T20:46:10.000Z'

describe('normalizeForecast', () => {
  const forecast = normalizeForecast(forecastResponse, FETCHED_AT)

  it('carries the point, zone and provenance', () => {
    expect(forecast.coordinates).toEqual({ latitude: 41.85, longitude: -87.65 })
    expect(forecast.timezone).toBe('America/Chicago')
    expect(forecast.utcOffsetSeconds).toBe(-21600)
    expect(forecast.elevation).toBe(179)
    expect(forecast.source.id).toBe('open-meteo')
    expect(forecast.fetchedAt).toBe(FETCHED_AT)
  })

  it('marks current conditions as model output, never as an observation', () => {
    expect(forecast.current.kind).toBe('model')
    expect(forecast.current.source.id).toBe('open-meteo')
  })

  it('normalizes current conditions', () => {
    expect(forecast.current).toMatchObject({
      time: '2026-12-14T20:45:00.000Z',
      condition: 'snow',
      isDay: true,
      temperature: 1.2,
      apparentTemperature: -3.4,
      humidity: 80,
      pressure: 1014.6,
      windSpeed: 21.6,
      windGust: 38.2,
      windDirection: 290,
      cloudCover: 100,
      precipitation: 0.2
    })
  })

  it('takes the values "current" lacks from the matching hourly step', () => {
    expect(forecast.current.dewPoint).toBe(-1.8)
    expect(forecast.current.visibility).toBe(6400)
    expect(forecast.current.uvIndex).toBe(0.4)
  })

  it('normalizes hourly steps with ISO-8601 UTC times', () => {
    expect(forecast.hourly).toHaveLength(3)
    expect(forecast.hourly[1]).toMatchObject({
      time: '2026-12-14T20:00:00.000Z',
      condition: 'snow',
      isDay: true,
      temperature: 1.2,
      precipitationProbability: 60,
      precipitation: 0.2,
      windDirection: 290
    })
    expect(forecast.hourly[2]?.isDay).toBe(false)
  })

  it('keeps missing values as null instead of inventing zeros', () => {
    expect(forecast.hourly[2]?.temperature).toBeNull()
    // The whole series was absent from the response.
    expect(forecast.hourly.map(hour => hour.snowfall)).toEqual([null, null, null])
    expect(forecast.daily[1]?.temperatureMin).toBeNull()
  })

  it('normalizes daily steps keyed by the local calendar date', () => {
    expect(forecast.daily.map(day => day.date)).toEqual(['2026-12-14', '2026-12-15'])
    expect(forecast.daily[0]).toMatchObject({
      time: '2026-12-14T06:00:00.000Z',
      condition: 'snow',
      temperatureMax: 2.1,
      temperatureMin: -3.2,
      sunrise: '2026-12-14T13:10:00.000Z',
      sunset: '2026-12-14T22:20:00.000Z',
      daylightDuration: 32940,
      precipitationSum: 3.8,
      rainSum: 0.4,
      snowfallSum: 4.2,
      precipitationProbabilityMax: 75,
      windDirectionDominant: 290
    })
  })

  it('adds showers to rain, and has no rain figure when neither was reported', () => {
    expect(forecast.hourly.map(hour => hour.rain)).toEqual([0, 0.3, null])
    expect(forecast.daily.map(day => day.rainSum)).toEqual([0.4, 0])
  })

  it('keeps 15-minute precipitation and snowfall, labelled by the end of each period', () => {
    expect(forecast.minutely).toEqual([
      { time: '2026-12-14T20:45:00.000Z', precipitation: 0, snowfall: 0 },
      { time: '2026-12-14T21:00:00.000Z', precipitation: 0.3, snowfall: 0.21 },
      { time: '2026-12-14T21:15:00.000Z', precipitation: null, snowfall: null }
    ])
  })

  it('drops hourly steps from before the current local day', () => {
    // 05:00 UTC on the 14th is 11 PM on the 13th in Chicago.
    const withYesterday = normalizeForecast({
      ...forecastResponse,
      hourly: { time: [Date.parse('2026-12-14T05:00:00Z') / 1000, ...forecastResponse.hourly!.time] }
    }, FETCHED_AT)
    expect(withYesterday.hourly.map(hour => hour.time)).toEqual(forecast.hourly.map(hour => hour.time))
  })

  it('has no 15-minute steps when the response carries none', () => {
    expect(normalizeForecast({ ...forecastResponse, minutely_15: undefined }, FETCHED_AT).minutely).toEqual([])
  })

  it('reads a zero sunrise or sunset as "not available", not as 1970', () => {
    expect(forecast.daily[1]?.sunrise).toBeNull()
    expect(forecast.daily[1]?.sunset).toBeNull()
  })

  it('falls back to UTC when the provider sends no usable time zone', () => {
    expect(normalizeForecast({ ...forecastResponse, timezone: 'Not/AZone' }, FETCHED_AT).timezone).toBe('UTC')
    expect(normalizeForecast({ ...forecastResponse, timezone: undefined }, FETCHED_AT).timezone).toBe('UTC')
  })

  it('survives a response with no data blocks', () => {
    const empty = normalizeForecast({ latitude: 10, longitude: 20 }, FETCHED_AT)
    expect(empty.minutely).toEqual([])
    expect(empty.hourly).toEqual([])
    expect(empty.daily).toEqual([])
    expect(empty.current.time).toBe(FETCHED_AT)
    expect(empty.current.temperature).toBeNull()
    expect(empty.current.condition).toBe('unknown')
    expect(empty.current.isDay).toBeNull()
    expect(empty.elevation).toBeNull()
  })
})

describe('hasNativeMinutely', () => {
  it('is true only where a model resolves 15 minutes', () => {
    expect(hasNativeMinutely({ latitude: 41.85, longitude: -87.65 })).toBe(true) // Chicago
    expect(hasNativeMinutely({ latitude: 52.52, longitude: 13.4 })).toBe(true) // Berlin
    expect(hasNativeMinutely({ latitude: 35.68, longitude: 139.69 })).toBe(false) // Tokyo
    expect(hasNativeMinutely({ latitude: -33.87, longitude: 151.21 })).toBe(false) // Sydney
    expect(hasNativeMinutely({ latitude: 61.22, longitude: -149.9 })).toBe(false) // Anchorage
  })
})

describe('normalizeDaily dates', () => {
  const day = (iso: string) => ({ time: [Date.parse(iso) / 1000] })

  it('uses the local date east of Greenwich, where the day starts on the previous UTC date', () => {
    // Midnight on 15 December in Tokyo.
    expect(normalizeDaily(day('2026-12-14T15:00:00Z'), 'Asia/Tokyo')[0]?.date).toBe('2026-12-15')
  })

  it('stays on the right date on daylight-saving days', () => {
    expect(normalizeDaily(day('2026-03-08T06:00:00Z'), 'America/Chicago')[0]?.date).toBe('2026-03-08')
    expect(normalizeDaily(day('2026-11-01T05:00:00Z'), 'America/Chicago')[0]?.date).toBe('2026-11-01')
  })
})

describe('normalizeGeocodingResults', () => {
  const results = normalizeGeocodingResults(geocodingResponse)

  it('builds shareable location ids', () => {
    expect(results[0]).toEqual({
      id: 'chicago-illinois-us-g4887398',
      kind: 'place',
      name: 'Chicago',
      admin1: 'Illinois',
      country: 'United States',
      countryCode: 'US',
      latitude: 41.85003,
      longitude: -87.65005,
      timezone: 'America/Chicago'
    })
    expect(results[1]?.id).toBe('paris-ile-de-france-region-fr-g2988507')
  })

  it('drops a time zone it cannot use', () => {
    expect(results[1]?.timezone).toBeNull()
  })

  it('fills absent fields with null', () => {
    expect(results[2]).toMatchObject({ id: 'nowhere-g999', admin1: null, country: null, countryCode: null, timezone: null })
  })

  it('skips entries without a position', () => {
    expect(results.map(result => result.name)).toEqual(['Chicago', 'Paris', 'Nowhere'])
  })

  it('answers an empty list when nothing matched', () => {
    // The API omits `results` entirely when there are no matches.
    expect(normalizeGeocodingResults({})).toEqual([])
    expect(normalizeGeocodingResults(null)).toEqual([])
  })
})

describe('normalizeAirQuality', () => {
  it('normalizes the current air quality as model output', () => {
    expect(normalizeAirQuality(airQualityResponse, FETCHED_AT)).toEqual({
      kind: 'model',
      source: expect.objectContaining({ id: 'open-meteo-air-quality' }),
      time: '2026-12-14T20:00:00.000Z',
      usAqi: 42,
      europeanAqi: 31,
      pm25: 9.8,
      pm10: 14.2,
      ozone: 48,
      nitrogenDioxide: 22.5,
      sulphurDioxide: null,
      carbonMonoxide: 240,
      hourly: [
        { time: '2026-12-14T20:00:00.000Z', usAqi: 42 },
        { time: '2026-12-14T21:00:00.000Z', usAqi: 55 },
        { time: '2026-12-14T22:00:00.000Z', usAqi: null }
      ],
      fetchedAt: FETCHED_AT
    })
  })

  it('survives an empty response', () => {
    const empty = normalizeAirQuality({}, FETCHED_AT)
    expect(empty.usAqi).toBeNull()
    expect(empty.hourly).toEqual([])
    expect(empty.time).toBe(FETCHED_AT)
  })
})
