/**
 * Iowa Environmental Mesonet radar tiles.
 *
 *  - Observed: NEXRAD base-reflectivity composite of the contiguous US, one mosaic every 5 minutes.
 *  - Forecast: NOAA HRRR simulated reflectivity from the latest model run, addressed by lead time.
 *
 * The two are returned as separate lists and are never merged into one timeline.
 */

import type { RadarFrame, RadarFrameSet } from '../../../shared/types/weather'
import { CONUS_RADAR_BOUNDS } from '../../../shared/utils/location'
import type { RadarProvider } from '../types'
import { fetchUpstream } from '../../utils/upstream'
import { SOURCES } from '../sources'

const PROVIDER = 'iem'
const BASE = 'https://mesonet.agron.iastate.edu'
const TILES = `${BASE}/cache/tile.py/1.0.0`

const OBSERVED_WINDOW_MINUTES = 60
const SCAN_INTERVAL_MINUTES = 5
/** Lead times offered for the simulation, in minutes. */
const FORECAST_LEADS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720]

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0')
}

/** `2026-12-14T17:40Z` → `202612141740` (UTC). */
export function scanTimestamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`
}

export function observedFrame(date: Date): RadarFrame {
  return {
    kind: 'observed',
    time: date.toISOString(),
    leadMinutes: null,
    tileUrl: `${TILES}/ridge::USCOMP-N0Q-${scanTimestamp(date)}/{z}/{x}/{y}.png`
  }
}

export function forecastFrames(leads: number[] = FORECAST_LEADS): RadarFrame[] {
  return leads.map(lead => ({
    kind: 'forecast',
    time: null,
    leadMinutes: lead,
    tileUrl: `${TILES}/hrrr::REFD-F${pad(lead, 4)}-0/{z}/{x}/{y}.png`
  }))
}

/**
 * Turns the provider's list of available scans into frames, oldest first. Unparseable entries
 * are skipped; the result is capped to the most recent hour.
 */
export function observedFrames(scans: { ts?: string }[] | undefined): RadarFrame[] {
  const dates = (scans ?? [])
    .map(scan => new Date(scan.ts ?? ''))
    .filter(date => !Number.isNaN(date.getTime()))
    .sort((a, b) => a.getTime() - b.getTime())
  return dates.slice(-(OBSERVED_WINDOW_MINUTES / SCAN_INTERVAL_MINUTES + 1)).map(observedFrame)
}

function isoMinute(date: Date): string {
  return `${date.toISOString().slice(0, 16)}Z`
}

export const iemRadar: RadarProvider = {
  async getFrames(): Promise<RadarFrameSet> {
    const now = new Date()
    const start = new Date(now.getTime() - (OBSERVED_WINDOW_MINUTES + SCAN_INTERVAL_MINUTES) * 60000)
    const raw = await fetchUpstream<{ scans?: { ts?: string }[] }>(`${BASE}/json/radar.py`, {
      provider: PROVIDER,
      query: { operation: 'list', product: 'N0Q', radar: 'USCOMP', start: isoMinute(start), end: isoMinute(now) }
    })
    return {
      observed: observedFrames(raw.scans),
      forecast: forecastFrames(),
      forecastNote: 'Simulated reflectivity from the most recent HRRR model run. Times are lead times from that run, not clock times.',
      observedSource: SOURCES.iemNexrad,
      forecastSource: SOURCES.iemHrrr,
      coverage: [...CONUS_RADAR_BOUNDS],
      fetchedAt: now.toISOString()
    }
  }
}
