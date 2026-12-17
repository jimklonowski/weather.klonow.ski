/**
 * NOAA National Weather Service (api.weather.gov) → normalized model. Pure functions; no I/O.
 */

import type { AlertSeverity, Coordinates, Observation, RadarWarning, WarningGeometry, WarningKind, WeatherAlert, WeatherStation } from '../../../shared/types/weather'
import { conditionFromText } from '../../../shared/utils/conditions'
import { haversineKm } from '../../../shared/utils/location'
import { msToKmh, paToHpa } from '../../../shared/utils/units'
import { SOURCES } from '../sources'

// --- Raw shapes (only the parts that are read) -------------------------------------------------

interface NwsQuantity {
  value?: number | null
  unitCode?: string
}

export interface NwsObservationResponse {
  properties?: {
    timestamp?: string
    textDescription?: string | null
    icon?: string | null
    temperature?: NwsQuantity
    dewpoint?: NwsQuantity
    windDirection?: NwsQuantity
    windSpeed?: NwsQuantity
    windGust?: NwsQuantity
    barometricPressure?: NwsQuantity
    seaLevelPressure?: NwsQuantity
    visibility?: NwsQuantity
    relativeHumidity?: NwsQuantity
    windChill?: NwsQuantity
    heatIndex?: NwsQuantity
    precipitationLastHour?: NwsQuantity
  }
}

export interface NwsStationsResponse {
  features?: {
    geometry?: { coordinates?: [number, number] }
    properties?: { stationIdentifier?: string, name?: string }
  }[]
}

export interface NwsPointResponse {
  properties?: {
    /** Forecast office responsible for the point, e.g. `LOT`. */
    cwa?: string
    observationStations?: string
    timeZone?: string
    relativeLocation?: { properties?: { city?: string, state?: string } }
  }
}

export interface NwsAlertsResponse {
  features?: {
    id?: string
    geometry?: { type?: string, coordinates?: unknown } | null
    properties?: {
      id?: string
      event?: string
      headline?: string | null
      description?: string | null
      instruction?: string | null
      severity?: string
      urgency?: string
      certainty?: string
      status?: string
      messageType?: string
      effective?: string | null
      onset?: string | null
      expires?: string | null
      ends?: string | null
      senderName?: string | null
      areaDesc?: string | null
    }
  }[]
}

export interface NwsPoint {
  office: string | null
  stationsUrl: string | null
  timezone: string | null
  city: string | null
  state: string | null
}

// --- Helpers -----------------------------------------------------------------------------------

function quantity(q: NwsQuantity | undefined): number | null {
  return typeof q?.value === 'number' && Number.isFinite(q.value) ? q.value : null
}

/** Temperatures arrive in °C; convert the rare Fahrenheit report. */
function celsius(q: NwsQuantity | undefined): number | null {
  const value = quantity(q)
  if (value === null) return null
  return q?.unitCode?.includes('degF') ? (value - 32) * 5 / 9 : value
}

/** Wind speeds arrive in km/h, occasionally m/s. */
function kmh(q: NwsQuantity | undefined): number | null {
  const value = quantity(q)
  if (value === null) return null
  return q?.unitCode?.includes('m_s-1') ? msToKmh(value) : value
}

function isoOrNull(value: string | null | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/**
 * Feels-like temperature. NWS publishes heat index or wind chill only when they apply; in between
 * the air temperature *is* the apparent temperature. Wind chill is recomputed from the standard
 * formula when the station omits it.
 */
function apparentTemperature(temperature: number | null, heatIndex: number | null, windChill: number | null, windKmh: number | null): number | null {
  if (heatIndex !== null) return heatIndex
  if (windChill !== null) return windChill
  if (temperature === null) return null
  if (temperature <= 10 && windKmh !== null && windKmh > 4.8) {
    const v = windKmh ** 0.16
    return 13.12 + 0.6215 * temperature - 11.37 * v + 0.3965 * temperature * v
  }
  if (temperature < 27) return temperature
  return null
}

// --- Normalizers -------------------------------------------------------------------------------

export function normalizePoint(raw: NwsPointResponse): NwsPoint {
  const p = raw.properties
  return {
    office: p?.cwa && /^[A-Z]{3}$/.test(p.cwa) ? p.cwa : null,
    stationsUrl: p?.observationStations ?? null,
    timezone: p?.timeZone ?? null,
    city: p?.relativeLocation?.properties?.city ?? null,
    state: p?.relativeLocation?.properties?.state ?? null
  }
}

export function normalizeStations(raw: NwsStationsResponse, origin: Coordinates, limit = 4): WeatherStation[] {
  const stations: WeatherStation[] = []
  for (const feature of raw.features ?? []) {
    const id = feature.properties?.stationIdentifier
    const coordinates = feature.geometry?.coordinates
    if (!id || !coordinates) continue
    const [longitude, latitude] = coordinates
    stations.push({
      id,
      name: tidyStationName(feature.properties?.name ?? id),
      latitude,
      longitude,
      distanceKm: Math.round(haversineKm(origin, { latitude, longitude }) * 10) / 10
    })
    if (stations.length >= limit) break
  }
  return stations
}

/** "Chicago, Chicago Midway Airport" → "Chicago Midway Airport" */
export function tidyStationName(name: string): string {
  const parts = name.split(',').map(part => part.trim()).filter(Boolean)
  const [first, second] = parts
  if (first && second && parts.length === 2 && second.toLowerCase().startsWith(first.toLowerCase())) return second
  return parts.join(', ')
}

/** Returns null when the report has no timestamp (nothing can be said about its age). */
export function normalizeObservation(raw: NwsObservationResponse, station: WeatherStation): Observation | null {
  const p = raw.properties
  const time = isoOrNull(p?.timestamp)
  if (!p || !time) return null

  const temperature = celsius(p.temperature)
  const windSpeed = kmh(p.windSpeed)
  const pressurePa = quantity(p.seaLevelPressure) ?? quantity(p.barometricPressure)

  return {
    kind: 'observation',
    source: SOURCES.nws,
    station,
    time,
    condition: conditionFromText(p.textDescription),
    isDay: p.icon ? (p.icon.includes('/night/') ? false : p.icon.includes('/day/') ? true : null) : null,
    temperature,
    apparentTemperature: apparentTemperature(temperature, celsius(p.heatIndex), celsius(p.windChill), windSpeed),
    humidity: quantity(p.relativeHumidity),
    dewPoint: celsius(p.dewpoint),
    pressure: pressurePa === null ? null : paToHpa(pressurePa),
    windSpeed,
    windGust: kmh(p.windGust),
    windDirection: quantity(p.windDirection),
    visibility: quantity(p.visibility),
    cloudCover: null,
    precipitation: quantity(p.precipitationLastHour),
    uvIndex: null
  }
}

const SEVERITY_RANK: Record<AlertSeverity, number> = { extreme: 0, severe: 1, moderate: 2, minor: 3, unknown: 4 }

function severity(value: string | undefined): AlertSeverity {
  const v = value?.toLowerCase()
  return v === 'extreme' || v === 'severe' || v === 'moderate' || v === 'minor' ? v : 'unknown'
}

/**
 * Active, real alerts for a point, most severe first. Tests, cancellations and alerts that have
 * already ended are dropped.
 */
export function normalizeAlerts(raw: NwsAlertsResponse, point: Coordinates, now: string | number | Date): WeatherAlert[] {
  const nowMs = new Date(now).getTime()
  const officialUrl = `https://forecast.weather.gov/MapClick.php?lat=${point.latitude}&lon=${point.longitude}`
  const alerts: WeatherAlert[] = []

  for (const feature of raw.features ?? []) {
    const p = feature.properties
    if (!p?.event) continue
    if (p.status && p.status !== 'Actual') continue
    if (p.messageType === 'Cancel') continue

    const expires = isoOrNull(p.expires)
    const ends = isoOrNull(p.ends)
    const until = ends ?? expires
    if (until && new Date(until).getTime() <= nowMs) continue

    alerts.push({
      id: p.id ?? feature.id ?? `${p.event}-${p.effective ?? ''}`,
      event: p.event,
      headline: p.headline ?? null,
      description: p.description?.trim() || null,
      instruction: p.instruction?.trim() || null,
      severity: severity(p.severity),
      urgency: p.urgency ?? null,
      certainty: p.certainty ?? null,
      effective: isoOrNull(p.effective),
      onset: isoOrNull(p.onset),
      expires,
      ends,
      sender: p.senderName ?? null,
      areaDescription: p.areaDesc ?? null,
      url: officialUrl
    })
  }

  return alerts.sort((a, b) =>
    SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]
    || (a.onset ?? a.effective ?? '').localeCompare(b.onset ?? b.effective ?? ''))
}

// --- Storm-based warnings (radar map) ----------------------------------------------------------

/**
 * Warnings issued for an area drawn by the forecaster rather than for whole counties or zones:
 * they arrive with their own polygon, and they are the ones that follow what is on the radar.
 */
export const WARNING_KINDS: Record<string, WarningKind> = {
  'Tornado Warning': 'tornado',
  'Extreme Wind Warning': 'tornado',
  'Severe Thunderstorm Warning': 'severe-thunderstorm',
  'Flash Flood Warning': 'flood',
  'Flood Warning': 'flood',
  'Snow Squall Warning': 'winter',
  'Dust Storm Warning': 'other',
  'Special Marine Warning': 'other'
}

/** The most severe kinds first, so they are drawn on top. */
const WARNING_KIND_RANK: Record<WarningKind, number> = { 'other': 0, 'winter': 1, 'flood': 2, 'severe-thunderstorm': 3, 'tornado': 4 }

/** Coordinates to 3 decimals (about 100 m): plenty for a map, and a third of the payload. */
function roundRing(ring: unknown): [number, number][] | null {
  if (!Array.isArray(ring) || ring.length < 4) return null
  const points: [number, number][] = []
  for (const point of ring) {
    if (!Array.isArray(point) || typeof point[0] !== 'number' || typeof point[1] !== 'number') return null
    points.push([Math.round(point[0] * 1000) / 1000, Math.round(point[1] * 1000) / 1000])
  }
  return points
}

function polygonRings(value: unknown): [number, number][][] | null {
  if (!Array.isArray(value) || !value.length) return null
  const rings = value.map(roundRing)
  return rings.every(ring => ring !== null) ? rings as [number, number][][] : null
}

function warningGeometry(geometry: { type?: string, coordinates?: unknown } | null | undefined): WarningGeometry | null {
  if (geometry?.type === 'Polygon') {
    const coordinates = polygonRings(geometry.coordinates)
    return coordinates ? { type: 'Polygon', coordinates } : null
  }
  if (geometry?.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
    const polygons = geometry.coordinates.map(polygonRings)
    if (!polygons.length || polygons.some(polygon => polygon === null)) return null
    return { type: 'MultiPolygon', coordinates: polygons as [number, number][][][] }
  }
  return null
}

/**
 * Active storm-based warnings with their outlines, least severe first (the drawing order).
 * Anything without a usable polygon, expired, cancelled or not a real alert is left out.
 */
export function normalizeWarnings(raw: NwsAlertsResponse, now: string | number | Date): RadarWarning[] {
  const nowMs = new Date(now).getTime()
  const warnings: RadarWarning[] = []

  for (const feature of raw.features ?? []) {
    const p = feature.properties
    const kind = p?.event ? WARNING_KINDS[p.event] : undefined
    if (!p?.event || !kind) continue
    if (p.status && p.status !== 'Actual') continue
    if (p.messageType === 'Cancel') continue

    const expires = isoOrNull(p.ends) ?? isoOrNull(p.expires)
    if (expires && new Date(expires).getTime() <= nowMs) continue

    const geometry = warningGeometry(feature.geometry)
    if (!geometry) continue

    warnings.push({
      id: p.id ?? feature.id ?? `${p.event}-${p.effective ?? ''}`,
      event: p.event,
      kind,
      severity: severity(p.severity),
      headline: p.headline ?? null,
      areaDescription: p.areaDesc ?? null,
      sender: p.senderName ?? null,
      expires,
      geometry
    })
  }

  return warnings.sort((a, b) => WARNING_KIND_RANK[a.kind] - WARNING_KIND_RANK[b.kind])
}
