/**
 * Unit conversion and formatting. Inputs are always the wire units (°C, km/h, hPa, mm, cm, m).
 */

export type TemperatureUnit = 'f' | 'c'
export type WindUnit = 'mph' | 'kmh' | 'ms' | 'kn'
export type PressureUnit = 'inhg' | 'hpa'
export type PrecipitationUnit = 'in' | 'mm'
export type DistanceUnit = 'mi' | 'km'
export type ClockFormat = '12h' | '24h'

export interface UnitPreferences {
  temperature: TemperatureUnit
  wind: WindUnit
  pressure: PressureUnit
  precipitation: PrecipitationUnit
  distance: DistanceUnit
}

export const US_UNITS: UnitPreferences = {
  temperature: 'f',
  wind: 'mph',
  pressure: 'inhg',
  precipitation: 'in',
  distance: 'mi'
}

export const METRIC_UNITS: UnitPreferences = {
  temperature: 'c',
  wind: 'kmh',
  pressure: 'hpa',
  precipitation: 'mm',
  distance: 'km'
}

/** Countries that use US customary units for weather. */
const US_UNIT_COUNTRIES = new Set(['US', 'PR', 'GU', 'VI', 'AS', 'MP', 'UM', 'LR', 'MM', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH'])

export function defaultUnitsForCountry(countryCode: string | null | undefined): UnitPreferences {
  return countryCode && US_UNIT_COUNTRIES.has(countryCode.toUpperCase()) ? US_UNITS : METRIC_UNITS
}

export const EM_DASH = '—'

// --- Conversions ---------------------------------------------------------------------------

export const celsiusToFahrenheit = (c: number) => c * 9 / 5 + 32
export const fahrenheitToCelsius = (f: number) => (f - 32) * 5 / 9
export const kmhToMph = (v: number) => v / 1.609344
export const kmhToMs = (v: number) => v / 3.6
export const kmhToKnots = (v: number) => v / 1.852
export const msToKmh = (v: number) => v * 3.6
export const hpaToInHg = (v: number) => v * 0.0295299830714
export const paToHpa = (v: number) => v / 100
export const mmToInches = (v: number) => v / 25.4
export const cmToInches = (v: number) => v / 2.54
export const metresToMiles = (v: number) => v / 1609.344
export const metresToKm = (v: number) => v / 1000

export function convertTemperature(celsius: number, unit: TemperatureUnit): number {
  return unit === 'f' ? celsiusToFahrenheit(celsius) : celsius
}

/** Converts a temperature *difference* (no offset). */
export function convertTemperatureDelta(celsius: number, unit: TemperatureUnit): number {
  return unit === 'f' ? celsius * 9 / 5 : celsius
}

export function convertWind(kmh: number, unit: WindUnit): number {
  switch (unit) {
    case 'mph': return kmhToMph(kmh)
    case 'ms': return kmhToMs(kmh)
    case 'kn': return kmhToKnots(kmh)
    default: return kmh
  }
}

export function convertPressure(hpa: number, unit: PressureUnit): number {
  return unit === 'inhg' ? hpaToInHg(hpa) : hpa
}

export function convertPrecipitation(mm: number, unit: PrecipitationUnit): number {
  return unit === 'in' ? mmToInches(mm) : mm
}

/** Snow depth: wire unit is cm; shown in inches or cm. */
export function convertSnowfall(cm: number, unit: PrecipitationUnit): number {
  return unit === 'in' ? cmToInches(cm) : cm
}

export function convertDistance(metres: number, unit: DistanceUnit): number {
  return unit === 'mi' ? metresToMiles(metres) : metresToKm(metres)
}

// --- Labels --------------------------------------------------------------------------------

export const WIND_UNIT_LABELS: Record<WindUnit, string> = { mph: 'mph', kmh: 'km/h', ms: 'm/s', kn: 'kn' }
export const PRESSURE_UNIT_LABELS: Record<PressureUnit, string> = { inhg: 'inHg', hpa: 'hPa' }
export const PRECIPITATION_UNIT_LABELS: Record<PrecipitationUnit, string> = { in: 'in', mm: 'mm' }
export const SNOWFALL_UNIT_LABELS: Record<PrecipitationUnit, string> = { in: 'in', mm: 'cm' }
export const DISTANCE_UNIT_LABELS: Record<DistanceUnit, string> = { mi: 'mi', km: 'km' }

// --- Formatting ----------------------------------------------------------------------------

function isMissing(value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || Number.isNaN(value)
}

/** Rounds half away from zero and never yields "-0". */
export function roundTo(value: number, digits = 0): number {
  const factor = 10 ** digits
  const rounded = Math.sign(value) * Math.round(Math.abs(value) * factor + Number.EPSILON) / factor
  return rounded === 0 ? 0 : rounded
}

function fixed(value: number, digits: number): string {
  return roundTo(value, digits).toFixed(digits)
}

/** `34°` — the unit letter is implied by the page-level setting. */
export function formatTemperature(celsius: number | null | undefined, unit: TemperatureUnit): string {
  if (isMissing(celsius)) return EM_DASH
  return `${roundTo(convertTemperature(celsius, unit))}°`
}

export function formatWindSpeed(kmh: number | null | undefined, unit: WindUnit, withUnit = true): string {
  if (isMissing(kmh)) return EM_DASH
  const value = roundTo(convertWind(kmh, unit), unit === 'ms' ? 1 : 0)
  return withUnit ? `${value} ${WIND_UNIT_LABELS[unit]}` : String(value)
}

export function formatPressure(hpa: number | null | undefined, unit: PressureUnit, withUnit = true): string {
  if (isMissing(hpa)) return EM_DASH
  const value = unit === 'inhg' ? fixed(hpaToInHg(hpa), 2) : String(roundTo(hpa))
  return withUnit ? `${value} ${PRESSURE_UNIT_LABELS[unit]}` : value
}

/** Liquid precipitation. Amounts too small to show at the unit's precision read as "Trace". */
export function formatPrecipitation(mm: number | null | undefined, unit: PrecipitationUnit, withUnit = true): string {
  if (isMissing(mm)) return EM_DASH
  const digits = unit === 'in' ? 2 : 1
  const value = convertPrecipitation(mm, unit)
  if (value > 0 && roundTo(value, digits) === 0) return 'Trace'
  const text = fixed(value, digits)
  return withUnit ? `${text} ${PRECIPITATION_UNIT_LABELS[unit]}` : text
}

export function formatSnowfall(cm: number | null | undefined, unit: PrecipitationUnit, withUnit = true): string {
  if (isMissing(cm)) return EM_DASH
  const value = convertSnowfall(cm, unit)
  if (value > 0 && roundTo(value, 1) === 0) return 'Trace'
  const text = fixed(value, 1)
  return withUnit ? `${text} ${SNOWFALL_UNIT_LABELS[unit]}` : text
}

/**
 * Rain and snow told apart: `0.25 in` for rain alone (or none), `1.2 in snow` for snow alone,
 * `0.10 in rain · 1.2 in snow` when both fell. Rain in mm, snow depth in cm.
 */
export function formatRainAndSnow(rain: number | null | undefined, snowfall: number | null | undefined, unit: PrecipitationUnit): string {
  if (isMissing(rain) && isMissing(snowfall)) return EM_DASH
  const snow = !isMissing(snowfall) && snowfall > 0
  if (snow && !isMissing(rain) && rain > 0) return `${formatPrecipitation(rain, unit)} rain · ${formatSnowfall(snowfall, unit)} snow`
  if (snow) return `${formatSnowfall(snowfall, unit)} snow`
  return formatPrecipitation(rain ?? 0, unit)
}

/** Visibility and other distances. Short distances keep one decimal. */
export function formatDistance(metres: number | null | undefined, unit: DistanceUnit, withUnit = true): string {
  if (isMissing(metres)) return EM_DASH
  const value = convertDistance(metres, unit)
  const text = value < 10 ? String(roundTo(value, 1)) : String(roundTo(value))
  return withUnit ? `${text} ${DISTANCE_UNIT_LABELS[unit]}` : text
}

/** A pollutant's concentration, µg/m³. Small amounts keep one decimal. */
export function formatConcentration(value: number | null | undefined): string {
  if (isMissing(value)) return EM_DASH
  return value < 10 ? String(roundTo(value, 1)) : String(roundTo(value))
}

export function formatPercent(value: number | null | undefined): string {
  if (isMissing(value)) return EM_DASH
  return `${roundTo(value)}%`
}

const COMPASS_POINTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'] as const

/** 16-point compass label for a bearing in degrees. */
export function compassDirection(degrees: number | null | undefined): string {
  if (isMissing(degrees)) return EM_DASH
  const normalized = ((degrees % 360) + 360) % 360
  return COMPASS_POINTS[Math.round(normalized / 22.5) % 16]!
}

export interface ScaleCategory {
  label: string
  /** Semantic colour name understood by the UI layer. */
  tone: 'success' | 'warning' | 'error' | 'info' | 'neutral'
}

/** WHO UV index exposure categories. */
export function uvCategory(uv: number | null | undefined): ScaleCategory | null {
  if (isMissing(uv)) return null
  const value = roundTo(uv)
  if (value <= 2) return { label: 'Low', tone: 'success' }
  if (value <= 5) return { label: 'Moderate', tone: 'warning' }
  if (value <= 7) return { label: 'High', tone: 'warning' }
  if (value <= 10) return { label: 'Very high', tone: 'error' }
  return { label: 'Extreme', tone: 'error' }
}

/** US EPA AQI categories. */
export function usAqiCategory(aqi: number | null | undefined): ScaleCategory | null {
  if (isMissing(aqi)) return null
  if (aqi <= 50) return { label: 'Good', tone: 'success' }
  if (aqi <= 100) return { label: 'Moderate', tone: 'warning' }
  if (aqi <= 150) return { label: 'Unhealthy for sensitive groups', tone: 'warning' }
  if (aqi <= 200) return { label: 'Unhealthy', tone: 'error' }
  if (aqi <= 300) return { label: 'Very unhealthy', tone: 'error' }
  return { label: 'Hazardous', tone: 'error' }
}

/** `9 h 9 min` */
export function formatDuration(seconds: number | null | undefined): string {
  if (isMissing(seconds)) return EM_DASH
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`
}
