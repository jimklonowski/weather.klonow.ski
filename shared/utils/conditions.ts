/**
 * Provider-neutral sky conditions: mapping from provider codes, and presentation (label + icon).
 */

import type { ConditionCode } from '../types/weather'

/** WMO 4677 weather interpretation codes, as used by Open-Meteo. */
const WMO_CODES: Record<number, ConditionCode> = {
  0: 'clear',
  1: 'mostly-clear',
  2: 'partly-cloudy',
  3: 'cloudy',
  45: 'fog',
  48: 'fog',
  51: 'drizzle',
  53: 'drizzle',
  55: 'drizzle',
  56: 'freezing-drizzle',
  57: 'freezing-drizzle',
  61: 'rain',
  63: 'rain',
  65: 'heavy-rain',
  66: 'freezing-rain',
  67: 'freezing-rain',
  71: 'snow',
  73: 'snow',
  75: 'heavy-snow',
  77: 'snow',
  80: 'rain-showers',
  81: 'rain-showers',
  82: 'heavy-rain',
  85: 'snow-showers',
  86: 'heavy-snow',
  95: 'thunderstorm',
  96: 'thunderstorm-hail',
  99: 'thunderstorm-hail'
}

export function conditionFromWmoCode(code: number | null | undefined): ConditionCode {
  if (code === null || code === undefined) return 'unknown'
  return WMO_CODES[code] ?? 'unknown'
}

/**
 * Maps free-text sky descriptions (e.g. NWS "Light Snow and Fog/Mist") to a condition.
 * Order matters: the most hazardous phenomenon mentioned wins.
 */
export function conditionFromText(text: string | null | undefined): ConditionCode {
  const t = (text ?? '').toLowerCase()
  if (!t.trim()) return 'unknown'
  if (t.includes('thunder')) return t.includes('hail') ? 'thunderstorm-hail' : 'thunderstorm'
  if (t.includes('freezing rain')) return 'freezing-rain'
  if (t.includes('freezing drizzle')) return 'freezing-drizzle'
  if (t.includes('sleet') || t.includes('ice pellets') || t.includes('wintry mix') || (t.includes('rain') && t.includes('snow'))) return 'sleet'
  if (t.includes('snow') || t.includes('blizzard') || t.includes('flurries')) {
    if (t.includes('heavy') || t.includes('blizzard')) return 'heavy-snow'
    return t.includes('shower') ? 'snow-showers' : 'snow'
  }
  if (t.includes('rain')) {
    if (t.includes('heavy')) return 'heavy-rain'
    return t.includes('shower') ? 'rain-showers' : 'rain'
  }
  if (t.includes('shower')) return 'rain-showers'
  if (t.includes('drizzle')) return 'drizzle'
  if (t.includes('fog') || t.includes('mist') || t.includes('haze') || t.includes('smoke')) return 'fog'
  if (t.includes('overcast') || t.includes('mostly cloudy') || t === 'cloudy') return 'cloudy'
  if (t.includes('partly cloudy') || t.includes('partly sunny')) return 'partly-cloudy'
  if (t.includes('mostly clear') || t.includes('mostly sunny') || t.includes('few clouds')) return 'mostly-clear'
  if (t.includes('clear') || t.includes('sunny') || t.includes('fair')) return 'clear'
  if (t.includes('cloud')) return 'cloudy'
  return 'unknown'
}

interface ConditionPresentation {
  label: string
  /** Night-time wording where "sunny" would be wrong. */
  nightLabel?: string
  /** Meteocons icon names (Iconify `meteocons` set). */
  day: string
  night: string
}

const PRESENTATION: Record<ConditionCode, ConditionPresentation> = {
  'clear': { label: 'Sunny', nightLabel: 'Clear', day: 'clear-day-fill', night: 'clear-night-fill' },
  'mostly-clear': { label: 'Mostly sunny', nightLabel: 'Mostly clear', day: 'partly-cloudy-day-fill', night: 'partly-cloudy-night-fill' },
  'partly-cloudy': { label: 'Partly cloudy', day: 'partly-cloudy-day-fill', night: 'partly-cloudy-night-fill' },
  'cloudy': { label: 'Cloudy', day: 'overcast-fill', night: 'overcast-fill' },
  'fog': { label: 'Fog', day: 'fog-day-fill', night: 'fog-night-fill' },
  'drizzle': { label: 'Drizzle', day: 'drizzle-fill', night: 'drizzle-fill' },
  'freezing-drizzle': { label: 'Freezing drizzle', day: 'sleet-fill', night: 'sleet-fill' },
  'rain': { label: 'Rain', day: 'rain-fill', night: 'rain-fill' },
  'heavy-rain': { label: 'Heavy rain', day: 'extreme-rain-fill', night: 'extreme-rain-fill' },
  'freezing-rain': { label: 'Freezing rain', day: 'sleet-fill', night: 'sleet-fill' },
  'sleet': { label: 'Wintry mix', day: 'sleet-fill', night: 'sleet-fill' },
  'snow': { label: 'Snow', day: 'snow-fill', night: 'snow-fill' },
  'heavy-snow': { label: 'Heavy snow', day: 'extreme-snow-fill', night: 'extreme-snow-fill' },
  'rain-showers': { label: 'Showers', day: 'partly-cloudy-day-rain-fill', night: 'partly-cloudy-night-rain-fill' },
  'snow-showers': { label: 'Snow showers', day: 'partly-cloudy-day-snow-fill', night: 'partly-cloudy-night-snow-fill' },
  'thunderstorm': { label: 'Thunderstorms', day: 'thunderstorms-day-fill', night: 'thunderstorms-night-fill' },
  'thunderstorm-hail': { label: 'Thunderstorms with hail', day: 'thunderstorms-extreme-fill', night: 'thunderstorms-extreme-fill' },
  'unknown': { label: 'Not available', day: 'not-available-fill', night: 'not-available-fill' }
}

/** Every weather icon the app can show, as `meteocons:<name>`, for bundling at build time. */
export const CONDITION_ICONS: string[] = [...new Set(Object.values(PRESENTATION).flatMap(entry => [entry.day, entry.night]))]
  .map(name => `meteocons:${name}`)

export function conditionLabel(code: ConditionCode, isDay: boolean | null = true): string {
  const entry = PRESENTATION[code]
  return isDay === false && entry.nightLabel ? entry.nightLabel : entry.label
}

/** Iconify icon name, e.g. `i-meteocons-snow-fill`. */
export function conditionIcon(code: ConditionCode, isDay: boolean | null = true): string {
  const entry = PRESENTATION[code]
  return `i-meteocons-${isDay === false ? entry.night : entry.day}`
}

/** Conditions during which precipitation is falling. */
export function isPrecipitating(code: ConditionCode): boolean {
  return !['clear', 'mostly-clear', 'partly-cloudy', 'cloudy', 'fog', 'unknown'].includes(code)
}
