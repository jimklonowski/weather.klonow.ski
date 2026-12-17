import { describe, expect, it } from 'vitest'
import type { NwsObservationResponse } from '../../server/providers/nws/normalize'
import {
  normalizeAlerts,
  normalizeObservation,
  normalizePoint,
  normalizeStations,
  normalizeWarnings,
  tidyStationName
} from '../../server/providers/nws/normalize'
import { alertsResponse, observationResponse, pointResponse, stationsResponse } from '../fixtures/nws'

const CHICAGO = { latitude: 41.85, longitude: -87.65 }
const STATION = { id: 'KMDW', name: 'Chicago Midway Airport', latitude: 41.78611, longitude: -87.75222, distanceKm: 11.1 }

/** The fixture observation with some properties replaced. */
function observationWith(properties: NonNullable<NwsObservationResponse['properties']>): NwsObservationResponse {
  return { properties: { ...observationResponse.properties, ...properties } }
}

describe('normalizePoint', () => {
  it('extracts the forecast office, stations link, zone and nearest city', () => {
    expect(normalizePoint(pointResponse)).toEqual({
      office: 'LOT',
      stationsUrl: 'https://api.weather.gov/gridpoints/LOT/75,72/stations',
      timezone: 'America/Chicago',
      city: 'Chicago',
      state: 'IL'
    })
  })

  it('answers nulls for an empty response', () => {
    expect(normalizePoint({})).toEqual({ office: null, stationsUrl: null, timezone: null, city: null, state: null })
  })

  it('ignores an office id that is not three letters', () => {
    expect(normalizePoint({ properties: { cwa: '../x' } }).office).toBeNull()
  })
})

describe('normalizeStations', () => {
  const stations = normalizeStations(stationsResponse, CHICAGO)

  it('keeps the provider order (nearest first) and skips stations without a position', () => {
    expect(stations.map(station => station.id)).toEqual(['KMDW', 'KORD', 'KCGX'])
  })

  it('reads GeoJSON coordinates as longitude, latitude', () => {
    expect(stations[0]).toMatchObject({ latitude: 41.78611, longitude: -87.75222 })
  })

  it('measures the distance from the requested point', () => {
    expect(stations[0]?.distanceKm).toBeGreaterThan(10.5)
    expect(stations[0]?.distanceKm).toBeLessThan(11.6)
  })

  it('tidies station names', () => {
    expect(stations.map(station => station.name)).toEqual([
      'Chicago Midway Airport',
      'Chicago-O\'Hare International Airport',
      'Northerly Island'
    ])
    expect(tidyStationName('Aurora, Aurora Municipal Airport')).toBe('Aurora Municipal Airport')
    expect(tidyStationName('Gary, Gary Regional, IN')).toBe('Gary, Gary Regional, IN')
    expect(tidyStationName('Waukegan Harbor')).toBe('Waukegan Harbor')
  })

  it('honours the limit', () => {
    expect(normalizeStations(stationsResponse, CHICAGO, 1).map(station => station.id)).toEqual(['KMDW'])
  })

  it('answers an empty list for an empty response', () => {
    expect(normalizeStations({}, CHICAGO)).toEqual([])
  })
})

describe('normalizeObservation', () => {
  const observation = normalizeObservation(observationResponse, STATION)

  it('marks the result as an observation from the station', () => {
    expect(observation?.kind).toBe('observation')
    expect(observation?.source.id).toBe('nws')
    expect(observation?.station).toEqual(STATION)
  })

  it('normalizes values to the wire units', () => {
    expect(observation).toMatchObject({
      time: '2026-12-14T19:53:00.000Z',
      condition: 'snow',
      isDay: true,
      temperature: 1.1,
      dewPoint: -1.1,
      humidity: 85.2,
      windSpeed: 22.32,
      windDirection: 290,
      visibility: 4828
    })
  })

  it('converts pressure from pascals, preferring sea-level pressure', () => {
    expect(observation?.pressure).toBeCloseTo(1014.8, 5)
    const withoutSeaLevel = normalizeObservation(observationWith({ seaLevelPressure: { value: null } }), STATION)
    expect(withoutSeaLevel?.pressure).toBeCloseTo(1014.2, 5)
  })

  it('keeps what the station did not report as null', () => {
    expect(observation?.windGust).toBeNull()
    expect(observation?.precipitation).toBeNull()
    expect(observation?.cloudCover).toBeNull()
    expect(observation?.uvIndex).toBeNull()
  })

  it('converts the occasional m/s wind and Fahrenheit temperature', () => {
    const converted = normalizeObservation(observationWith({
      temperature: { unitCode: 'wmoUnit:degF', value: 50 },
      windSpeed: { unitCode: 'wmoUnit:m_s-1', value: 5 }
    }), STATION)
    expect(converted?.temperature).toBeCloseTo(10, 6)
    expect(converted?.windSpeed).toBeCloseTo(18, 6)
  })

  it('reads day or night from the icon', () => {
    const night = normalizeObservation(observationWith({ icon: 'https://api.weather.gov/icons/land/night/snow?size=medium' }), STATION)
    expect(night?.isDay).toBe(false)
    expect(normalizeObservation(observationWith({ icon: null }), STATION)?.isDay).toBeNull()
  })

  it('answers null when the report has no timestamp', () => {
    expect(normalizeObservation(observationWith({ timestamp: undefined }), STATION)).toBeNull()
    expect(normalizeObservation(observationWith({ timestamp: 'not a date' }), STATION)).toBeNull()
    expect(normalizeObservation({}, STATION)).toBeNull()
  })

  describe('feels-like temperature', () => {
    const feelsLike = (properties: NonNullable<NwsObservationResponse['properties']>) =>
      normalizeObservation(observationWith({ windChill: { value: null }, heatIndex: { value: null }, ...properties }), STATION)?.apparentTemperature

    it('uses the wind chill or heat index the station reports', () => {
      expect(observation?.apparentTemperature).toBe(-3.9)
      expect(feelsLike({ temperature: { value: 33 }, heatIndex: { value: 38.5 } })).toBe(38.5)
    })

    it('computes wind chill when the station omits it', () => {
      const value = feelsLike({ temperature: { value: -5 }, windSpeed: { value: 20 } })
      expect(value).toBeGreaterThan(-12.1)
      expect(value).toBeLessThan(-11.1)
    })

    it('equals the air temperature in mild weather or calm air', () => {
      expect(feelsLike({ temperature: { value: 15 }, windSpeed: { value: 20 } })).toBe(15)
      expect(feelsLike({ temperature: { value: -5 }, windSpeed: { value: 3 } })).toBe(-5)
    })

    it('is unknown in heat without a reported heat index', () => {
      expect(feelsLike({ temperature: { value: 31 } })).toBeNull()
      expect(feelsLike({ temperature: { value: null } })).toBeNull()
    })
  })
})

describe('normalizeAlerts', () => {
  const now = '2026-12-14T20:00:00Z'
  const alerts = normalizeAlerts(alertsResponse, CHICAGO, now)

  it('drops tests, cancellations, ended alerts and malformed entries', () => {
    expect(alerts.map(alert => alert.event)).not.toContain('Test Message')
    expect(alerts.map(alert => alert.event)).not.toContain('Dense Fog Advisory')
    expect(alerts.map(alert => alert.event)).not.toContain('Freeze Warning')
    expect(alerts).toHaveLength(5)
  })

  it('orders by severity, then by onset', () => {
    expect(alerts.map(alert => alert.event)).toEqual([
      'Tornado Warning',
      'Lakeshore Flood Warning',
      'Winter Storm Warning',
      'Wind Advisory',
      'Special Weather Statement'
    ])
  })

  it('keeps an alert whose message has expired while the event has not ended', () => {
    const wind = alerts.find(alert => alert.event === 'Wind Advisory')
    expect(wind?.expires).toBe('2026-12-14T19:00:00.000Z')
    expect(wind?.ends).toBe('2026-12-15T06:00:00.000Z')
  })

  it('normalizes text, times and severity', () => {
    expect(alerts.find(alert => alert.event === 'Winter Storm Warning')).toEqual({
      id: 'urn:oid:winter-storm',
      event: 'Winter Storm Warning',
      headline: 'Winter Storm Warning issued December 14 at 10:30AM CST',
      description: 'Heavy snow expected. Total accumulations of 6 to 9 inches.',
      instruction: 'Travel only in an emergency.',
      severity: 'severe',
      urgency: 'Expected',
      certainty: 'Likely',
      effective: '2026-12-14T16:30:00.000Z',
      onset: '2026-12-15T00:00:00.000Z',
      expires: '2026-12-15T12:00:00.000Z',
      ends: '2026-12-15T18:00:00.000Z',
      sender: 'NWS Chicago IL',
      areaDescription: 'Cook',
      url: 'https://forecast.weather.gov/MapClick.php?lat=41.85&lon=-87.65'
    })
  })

  it('fills absent fields with null and unrecognised severity with "unknown"', () => {
    expect(alerts.find(alert => alert.event === 'Special Weather Statement')).toMatchObject({
      id: 'https://api.weather.gov/alerts/urn:oid:statement',
      severity: 'unknown',
      headline: null,
      description: null,
      instruction: null,
      expires: null,
      ends: null,
      sender: null
    })
  })

  it('links every alert to the official forecast page for the point', () => {
    expect(alerts.every(alert => alert.url?.startsWith('https://forecast.weather.gov/'))).toBe(true)
  })

  it('drops alerts once their end time passes', () => {
    const later = normalizeAlerts(alertsResponse, CHICAGO, '2026-12-14T20:31:00Z')
    expect(later.map(alert => alert.event)).not.toContain('Tornado Warning')
  })

  it('answers an empty list for an empty response', () => {
    expect(normalizeAlerts({}, CHICAGO, now)).toEqual([])
  })
})

describe('normalizeWarnings', () => {
  const now = '2026-12-17T13:00:00Z'
  const square = [[[-88.1234567, 41.9], [-88.0, 41.9], [-88.0, 42.0], [-88.1234567, 41.9]]]

  function feature(properties: Record<string, unknown>, geometry: unknown = { type: 'Polygon', coordinates: square }) {
    return {
      id: 'https://api.weather.gov/alerts/x',
      geometry: geometry as never,
      properties: {
        id: 'urn:oid:1',
        status: 'Actual',
        messageType: 'Alert',
        severity: 'Severe',
        expires: '2026-12-17T14:00:00Z',
        ...properties
      }
    }
  }

  it('keeps storm-based warnings with their outline, rounded to about 100 m', () => {
    const [warning] = normalizeWarnings({ features: [feature({ event: 'Tornado Warning', senderName: 'NWS Chicago IL', areaDesc: 'Cook, IL' })] }, now)
    expect(warning).toEqual({
      id: 'urn:oid:1',
      event: 'Tornado Warning',
      kind: 'tornado',
      severity: 'severe',
      headline: null,
      areaDescription: 'Cook, IL',
      sender: 'NWS Chicago IL',
      expires: '2026-12-17T14:00:00.000Z',
      geometry: { type: 'Polygon', coordinates: [[[-88.123, 41.9], [-88, 41.9], [-88, 42], [-88.123, 41.9]]] }
    })
  })

  it('reads multipolygons', () => {
    const [warning] = normalizeWarnings({ features: [feature({ event: 'Flood Warning' }, { type: 'MultiPolygon', coordinates: [square, square] })] }, now)
    expect(warning?.geometry.type).toBe('MultiPolygon')
    expect(warning?.kind).toBe('flood')
  })

  it('leaves out zone-based alerts, other events, broken outlines, cancellations, tests and expired warnings', () => {
    const features = [
      feature({ event: 'Winter Storm Warning' }),
      feature({ event: 'Tornado Warning' }, null),
      feature({ event: 'Tornado Warning' }, { type: 'Polygon', coordinates: [[[0, 0], [1, 1]]] }),
      feature({ event: 'Tornado Warning' }, { type: 'Point', coordinates: [0, 0] }),
      feature({ event: 'Tornado Warning', messageType: 'Cancel' }),
      feature({ event: 'Tornado Warning', status: 'Test' }),
      feature({ event: 'Tornado Warning', expires: '2026-12-17T12:59:00Z' })
    ]
    expect(normalizeWarnings({ features }, now)).toEqual([])
  })

  it('uses the end of the event over the message expiry', () => {
    const [warning] = normalizeWarnings({ features: [feature({ event: 'Flash Flood Warning', expires: '2026-12-17T12:00:00Z', ends: '2026-12-17T18:00:00Z' })] }, now)
    expect(warning?.expires).toBe('2026-12-17T18:00:00.000Z')
  })

  it('orders the most severe kinds last, so they are drawn on top', () => {
    const warnings = normalizeWarnings({
      features: [
        feature({ event: 'Tornado Warning', id: 'a' }),
        feature({ event: 'Snow Squall Warning', id: 'b' }),
        feature({ event: 'Severe Thunderstorm Warning', id: 'c' })
      ]
    }, now)
    expect(warnings.map(warning => warning.kind)).toEqual(['winter', 'severe-thunderstorm', 'tornado'])
  })
})
