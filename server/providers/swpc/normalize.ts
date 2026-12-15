/**
 * NOAA Space Weather Prediction Center → normalized geomagnetic forecast. Pure; no I/O.
 */

import type { KpForecastStep } from '../types'

/** One row of `noaa-planetary-k-index-forecast.json`. Times are UTC without a zone marker. */
export interface SwpcKpEntry {
  time_tag?: string
  kp?: number | string | null
  /** `observed`, `estimated` or `predicted`. */
  observed?: string
  noaa_scale?: string | null
}

/** The feed has also been published as rows of strings under a header row. */
export type SwpcKpResponse = (SwpcKpEntry | (string | null)[])[]

const STEP_MS = 3 * 3600 * 1000

function parseUtc(text: string | null | undefined): number {
  if (!text) return Number.NaN
  const normalized = text.trim().replace(' ', 'T')
  return Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(normalized) ? normalized : `${normalized}Z`)
}

/** Steps in time order. Rows that cannot be read (including a header row) are skipped. */
export function normalizeKpForecast(raw: SwpcKpResponse | null | undefined): KpForecastStep[] {
  if (!Array.isArray(raw)) return []
  const steps: KpForecastStep[] = []
  for (const row of raw) {
    const entry: SwpcKpEntry = Array.isArray(row)
      ? { time_tag: row[0] ?? undefined, kp: row[1], observed: row[2] ?? undefined }
      : row ?? {}
    const start = parseUtc(entry.time_tag)
    const kp = typeof entry.kp === 'string' ? Number.parseFloat(entry.kp) : entry.kp
    if (!Number.isFinite(start) || typeof kp !== 'number' || !Number.isFinite(kp)) continue
    steps.push({
      start: new Date(start).toISOString(),
      end: new Date(start + STEP_MS).toISOString(),
      kp,
      predicted: entry.observed !== 'observed'
    })
  }
  return steps.sort((a, b) => a.start.localeCompare(b.start))
}
