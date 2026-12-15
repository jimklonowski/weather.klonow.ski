import { describe, expect, it } from 'vitest'
import {
  coordinatesToken,
  formatCoordinates,
  formatLocationName,
  formatLocationRegion,
  haversineKm,
  isLikelyNwsCoverage,
  isValidCoordinates,
  parseLocationToken,
  placeToken,
  roundCoordinate,
  slugify
} from '../shared/utils/location'

describe('parseLocationToken', () => {
  it('reads the geocoder id from a place token', () => {
    expect(parseLocationToken('chicago-illinois-us-g4887398')).toEqual({ kind: 'place', geocoderId: 4887398 })
    expect(parseLocationToken('g4887398')).toEqual({ kind: 'place', geocoderId: 4887398 })
  })

  it('treats the slug as decoration: only the id matters', () => {
    expect(parseLocationToken('anything-at-all-g4887398')).toEqual({ kind: 'place', geocoderId: 4887398 })
  })

  it('reads coordinates', () => {
    expect(parseLocationToken('41.85,-87.65')).toEqual({ kind: 'coordinates', latitude: 41.85, longitude: -87.65 })
    expect(parseLocationToken(' -33.87,151.21 ')).toEqual({ kind: 'coordinates', latitude: -33.87, longitude: 151.21 })
  })

  it('rejects coordinates that are off the globe', () => {
    expect(parseLocationToken('91,0')).toBeNull()
    expect(parseLocationToken('41.85,-187.65')).toBeNull()
  })

  it('rejects anything else', () => {
    expect(parseLocationToken('chicago')).toBeNull()
    expect(parseLocationToken('smog4887398')).toBeNull()
    expect(parseLocationToken('place-g0')).toBeNull()
    expect(parseLocationToken('')).toBeNull()
    expect(parseLocationToken(null)).toBeNull()
    expect(parseLocationToken(`${'a'.repeat(200)}-g1`)).toBeNull()
  })
})

describe('placeToken', () => {
  it('builds a readable slug ending in the geocoder id', () => {
    expect(placeToken({ name: 'Chicago', admin1: 'Illinois', countryCode: 'US', geocoderId: 4887398 }))
      .toBe('chicago-illinois-us-g4887398')
  })

  it('strips accents and punctuation', () => {
    expect(placeToken({ name: 'Paris', admin1: 'Île-de-France Region', countryCode: 'FR', geocoderId: 2988507 }))
      .toBe('paris-ile-de-france-region-fr-g2988507')
    expect(slugify('São Paulo')).toBe('sao-paulo')
    expect(slugify('  St. John\'s  ')).toBe('st-john-s')
  })

  it('falls back to the bare id when the name has no Latin letters', () => {
    expect(placeToken({ name: '東京', geocoderId: 1850147 })).toBe('g1850147')
  })

  it('round-trips through parseLocationToken', () => {
    const token = placeToken({ name: 'Tokyo', admin1: 'Tokyo', countryCode: 'JP', geocoderId: 1850147 })
    expect(parseLocationToken(token)).toEqual({ kind: 'place', geocoderId: 1850147 })
  })
})

describe('coordinates', () => {
  it('rounds to about 100 m in tokens', () => {
    expect(coordinatesToken(41.85003, -87.65005)).toBe('41.85,-87.65')
    expect(coordinatesToken(41.87811, -87.6298)).toBe('41.878,-87.63')
  })

  it('never writes negative zero', () => {
    expect(coordinatesToken(-0.0001, 0)).toBe('0,0')
    expect(Object.is(roundCoordinate(-0.0001), 0)).toBe(true)
  })

  it('round-trips through parseLocationToken', () => {
    expect(parseLocationToken(coordinatesToken(48.8566, 2.3522))).toEqual({ kind: 'coordinates', latitude: 48.857, longitude: 2.352 })
  })

  it('validates ranges', () => {
    expect(isValidCoordinates(90, 180)).toBe(true)
    expect(isValidCoordinates(-90.1, 0)).toBe(false)
    expect(isValidCoordinates(0, 180.1)).toBe(false)
    expect(isValidCoordinates(Number.NaN, 0)).toBe(false)
  })

  it('formats with hemisphere letters', () => {
    expect(formatCoordinates(41.85, -87.65)).toBe('41.85°N, 87.65°W')
    expect(formatCoordinates(-33.87, 151.21)).toBe('33.87°S, 151.21°E')
  })
})

describe('location names', () => {
  const chicago = { name: 'Chicago', admin1: 'Illinois', country: 'United States', countryCode: 'US' }
  const paris = { name: 'Paris', admin1: 'Île-de-France', country: 'France', countryCode: 'FR' }

  it('pairs US places with the state and others with the country', () => {
    expect(formatLocationName(chicago)).toBe('Chicago, Illinois')
    expect(formatLocationName(paris)).toBe('Paris, France')
  })

  it('does not repeat a name that equals its region', () => {
    expect(formatLocationName({ name: 'Singapore', admin1: null, country: 'Singapore', countryCode: 'SG' })).toBe('Singapore')
  })

  it('copes with a missing region', () => {
    expect(formatLocationName({ name: 'Chicago', admin1: null, country: 'United States', countryCode: 'US' })).toBe('Chicago')
    expect(formatLocationName({ name: 'Somewhere', admin1: null, country: null, countryCode: null })).toBe('Somewhere')
  })

  it('builds the secondary line without duplicates', () => {
    expect(formatLocationRegion(chicago)).toBe('Illinois, United States')
    expect(formatLocationRegion({ name: 'Tokyo', admin1: 'Tokyo', country: 'Japan', countryCode: 'JP' })).toBe('Japan')
    expect(formatLocationRegion({ name: 'Somewhere', admin1: null, country: null, countryCode: null })).toBe('')
  })
})

describe('geography', () => {
  it('measures great-circle distance', () => {
    const chicago = { latitude: 41.85, longitude: -87.65 }
    const newYork = { latitude: 40.7128, longitude: -74.006 }
    expect(haversineKm(chicago, chicago)).toBe(0)
    expect(haversineKm(chicago, newYork)).toBeGreaterThan(1130)
    expect(haversineKm(chicago, newYork)).toBeLessThan(1160)
  })

  it('knows roughly where the US National Weather Service forecasts', () => {
    expect(isLikelyNwsCoverage({ latitude: 41.85, longitude: -87.65 })).toBe(true) // Chicago
    expect(isLikelyNwsCoverage({ latitude: 21.3, longitude: -157.86 })).toBe(true) // Honolulu
    expect(isLikelyNwsCoverage({ latitude: 61.2, longitude: -149.9 })).toBe(true) // Anchorage
    expect(isLikelyNwsCoverage({ latitude: 18.47, longitude: -66.1 })).toBe(true) // San Juan
    expect(isLikelyNwsCoverage({ latitude: 48.86, longitude: 2.35 })).toBe(false) // Paris
    expect(isLikelyNwsCoverage({ latitude: 19.43, longitude: -99.13 })).toBe(false) // Mexico City
    expect(isLikelyNwsCoverage({ latitude: -33.87, longitude: 151.21 })).toBe(false) // Sydney
  })
})
