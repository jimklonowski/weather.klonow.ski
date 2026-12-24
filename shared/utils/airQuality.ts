/**
 * The US air quality index over the coming hours, read out of the hourly series. Pure functions.
 */

import type { AirQualityHour } from '../types/weather'

const HOUR = 3600_000

/** Top of each US EPA category, from Good up. */
const BAND_TOPS = [50, 100, 150, 200, 300, 500] as const

/** The categories in as few words as an axis has room for, from Good up. */
export const US_AQI_BAND_LABELS = ['Good', 'Moderate', 'Sensitive', 'Unhealthy', 'Very unhealthy', 'Hazardous'] as const

/** A value in a category still gets a bar that can be seen. */
const MIN_LEVEL = 0.04

/** How many categories, counted from Good, a scale needs to hold `aqi`. */
function bandsFor(aqi: number): number {
  const index = BAND_TOPS.findIndex(top => aqi <= top)
  return index === -1 ? BAND_TOPS.length : index + 1
}

/**
 * Height of `aqi` from 0 to 1 on a scale of the first `bands` categories, each given the same
 * share of it: the index is itself built category by category, and its upper ones are several
 * times as wide as the lower.
 */
export function usAqiLevel(aqi: number, bands: number): number {
  let floor = 0
  for (let index = 0; index < bands; index++) {
    const top = BAND_TOPS[index]!
    if (aqi <= top) return Math.max(MIN_LEVEL, (index + Math.max(0, aqi - floor) / (top - floor)) / bands)
    floor = top
  }
  return 1
}

export interface AirQualityStep {
  time: number
  usAqi: number | null
  /** Bar height from 0 to 1; 0 where the hour has no value. */
  level: number
}

export interface AirQualityOutlook {
  steps: AirQualityStep[]
  /** Categories on the scale, from Good up. Never fewer than two, so clean air stays in the lower half. */
  bands: number
  /** Lowest index among the steps. */
  low: number
  /** The first of the hours with the highest index. */
  peak: { time: number, usAqi: number }
}

/**
 * The hourly index from the hour that contains `now` on. Null when fewer than two of those hours
 * carry a value: one bar is not an outlook.
 */
export function airQualityOutlook(hourly: AirQualityHour[], now: string | number | Date, count = 24): AirQualityOutlook | null {
  const nowMs = new Date(now).getTime()
  const ahead = hourly
    .map(step => ({ time: new Date(step.time).getTime(), usAqi: step.usAqi }))
    .filter(step => step.time + HOUR > nowMs)
    .sort((a, b) => a.time - b.time)
    .slice(0, count)

  const known = ahead.filter((step): step is { time: number, usAqi: number } => step.usAqi !== null)
  if (known.length < 2) return null

  const peak = known.reduce((top, step) => step.usAqi > top.usAqi ? step : top)
  const low = Math.min(...known.map(step => step.usAqi))
  const bands = Math.max(2, bandsFor(peak.usAqi))

  return {
    steps: ahead.map(step => ({ ...step, level: step.usAqi === null ? 0 : usAqiLevel(step.usAqi, bands) })),
    bands,
    low,
    peak: { time: peak.time, usAqi: peak.usAqi }
  }
}
