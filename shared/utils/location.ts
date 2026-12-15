/**
 * Location URL tokens and geographic helpers.
 *
 * A token is everything needed to resolve a place, so location URLs are shareable:
 *   chicago-illinois-us-g4887398   slug (decorative) + geocoder id (authoritative)
 *   41.85,-87.65                   raw coordinates
 */

import type { Coordinates, WeatherLocation } from '../types/weather'

export type ParsedLocationToken
  = | { kind: 'place', geocoderId: number }
    | ({ kind: 'coordinates' } & Coordinates)

const COORDINATE_TOKEN = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/
const PLACE_TOKEN = /(?:^|-)g(\d{1,12})$/

export function isValidCoordinates(latitude: number, longitude: number): boolean {
  return Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
}

/** Rounds a coordinate; 3 decimals ≈ 110 m, 2 ≈ 1.1 km. */
export function roundCoordinate(value: number, digits = 3): number {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  return rounded === 0 ? 0 : rounded
}

export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function coordinatesToken(latitude: number, longitude: number): string {
  return `${roundCoordinate(latitude)},${roundCoordinate(longitude)}`
}

export function placeToken(parts: { name: string, admin1?: string | null, countryCode?: string | null, geocoderId: number }): string {
  const slug = slugify([parts.name, parts.admin1, parts.countryCode].filter(Boolean).join(' '))
  return slug ? `${slug}-g${parts.geocoderId}` : `g${parts.geocoderId}`
}

export function parseLocationToken(token: string | null | undefined): ParsedLocationToken | null {
  if (!token) return null
  const value = token.trim()
  if (value.length > 200) return null

  const coordinates = COORDINATE_TOKEN.exec(value)
  if (coordinates) {
    const latitude = Number(coordinates[1])
    const longitude = Number(coordinates[2])
    return isValidCoordinates(latitude, longitude) ? { kind: 'coordinates', latitude, longitude } : null
  }

  const place = PLACE_TOKEN.exec(value)
  if (place) {
    const geocoderId = Number(place[1])
    return Number.isSafeInteger(geocoderId) && geocoderId > 0 ? { kind: 'place', geocoderId } : null
  }
  return null
}

/** `41.85°N, 87.65°W` */
export function formatCoordinates(latitude: number, longitude: number, digits = 2): string {
  const lat = `${Math.abs(latitude).toFixed(digits)}°${latitude >= 0 ? 'N' : 'S'}`
  const lon = `${Math.abs(longitude).toFixed(digits)}°${longitude >= 0 ? 'E' : 'W'}`
  return `${lat}, ${lon}`
}

type NamedLocation = Pick<WeatherLocation, 'name' | 'admin1' | 'country' | 'countryCode'>

/** `Chicago, Illinois` for US places, `Paris, France` elsewhere. */
export function formatLocationName(location: NamedLocation): string {
  const region = location.countryCode === 'US'
    ? location.admin1
    : (location.country ?? location.admin1)
  return region && region !== location.name ? `${location.name}, ${region}` : location.name
}

/** Secondary line for search results: `Illinois, United States`. */
export function formatLocationRegion(location: NamedLocation): string {
  return [location.admin1, location.country]
    .filter((part, index, all) => part && part !== location.name && all.indexOf(part) === index)
    .join(', ')
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: Coordinates, b: Coordinates): number {
  const toRad = (deg: number) => deg * Math.PI / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** [west, south, east, north] */
export type BoundingBox = readonly [number, number, number, number]

export function isWithinBounds(point: Coordinates, bounds: BoundingBox): boolean {
  const [west, south, east, north] = bounds
  return point.longitude >= west && point.longitude <= east && point.latitude >= south && point.latitude <= north
}

/**
 * Generous boxes around the areas the US National Weather Service forecasts for. Used only to
 * avoid pointless upstream calls; the NWS API remains the authority on what it covers.
 */
export const NWS_COVERAGE: readonly BoundingBox[] = [
  [-125.5, 24, -66, 49.8], // contiguous US
  [-180, 50.5, -129, 72], // Alaska
  [172, 50.5, 180, 54], // western Aleutians
  [-161.5, 18.5, -154.5, 22.7], // Hawaii
  [-68.2, 17.4, -64.2, 18.8], // Puerto Rico, US Virgin Islands
  [144, 13, 146.5, 20.8], // Guam, Northern Mariana Islands
  [-171.2, -14.7, -168, -11] // American Samoa
]

export function isLikelyNwsCoverage(point: Coordinates): boolean {
  return NWS_COVERAGE.some(bounds => isWithinBounds(point, bounds))
}

/** Extent of the contiguous-US radar composite. */
export const CONUS_RADAR_BOUNDS: BoundingBox = [-126, 24, -66, 50]
