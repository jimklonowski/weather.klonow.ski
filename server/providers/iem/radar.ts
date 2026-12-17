/**
 * Iowa Environmental Mesonet radar tiles.
 *
 *  - Observed: NEXRAD base-reflectivity composite of the contiguous US, one mosaic every 5 minutes.
 *  - Forecast: NOAA HRRR simulated reflectivity, addressed by model run and lead time.
 *
 * The two are returned as separate lists and are never merged into one timeline.
 *
 * HRRR runs reach IEM two to three hours after they start, so the first lead times of the newest
 * run are already in the past. The run time IEM publishes turns each lead into a valid clock time:
 * frames that have passed are dropped, and the tiles are pinned to that run so a newer run
 * arriving mid-loop cannot swap imagery under a label.
 */

import type { RadarFrame, RadarFrameSet } from '../../../shared/types/weather'
import { CONUS_RADAR_BOUNDS } from '../../../shared/utils/location'
import type { RadarProvider } from '../types'
import { fetchUpstream } from '../../utils/upstream'
import { SOURCES } from '../sources'

const PROVIDER = 'iem'
const BASE = 'https://mesonet.agron.iastate.edu'
const TILES = `${BASE}/cache/tile.py/1.0.0`
/** Metadata of the newest HRRR run's analysis image; every lead of the run shares its start time. */
const HRRR_RUN = `${BASE}/data/gis/images/4326/hrrr/refd_0000.json`

const OBSERVED_WINDOW_MINUTES = 60
const SCAN_INTERVAL_MINUTES = 5

/** HRRR reflectivity is published every 15 minutes out to 18 hours. */
const HRRR_STEP_MINUTES = 15
const HRRR_LAST_LEAD_MINUTES = 18 * 60
/** Half-hourly frames up to this far ahead of now, hourly after. */
const FORECAST_DENSE_MINUTES = 3 * 60
/** Lead times used when the run time cannot be read, labelled as leads rather than clock times. */
const FALLBACK_LEADS = [15, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720]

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

/**
 * Lead times worth showing from a run that started at `run`: the first one whose valid time is
 * at or just before now, then every 30 minutes for three hours, then hourly to the run's end.
 */
export function forecastLeads(run: Date, now: Date): number[] {
  const elapsed = (now.getTime() - run.getTime()) / 60000
  // The step in progress: its picture is the closest the model has to "now".
  const first = Math.max(0, Math.floor(elapsed / HRRR_STEP_MINUTES) * HRRR_STEP_MINUTES)
  const leads: number[] = []
  for (let lead = first; lead <= HRRR_LAST_LEAD_MINUTES; lead += HRRR_STEP_MINUTES) {
    const ahead = lead - first
    const step = ahead < FORECAST_DENSE_MINUTES ? 30 : 60
    if (ahead % step === 0) leads.push(lead)
  }
  return leads
}

/** Simulation frames from a known run, each with the clock time it shows. */
export function forecastFrames(run: Date, leads: number[]): RadarFrame[] {
  const stamp = scanTimestamp(run)
  return leads.map(lead => ({
    kind: 'forecast',
    time: new Date(run.getTime() + lead * 60000).toISOString(),
    leadMinutes: lead,
    tileUrl: `${TILES}/hrrr::REFD-F${pad(lead, 4)}-${stamp}/{z}/{x}/{y}.png`
  }))
}

/** Simulation frames of whatever run is newest, when its start time is unknown: leads only. */
export function unpinnedForecastFrames(leads: number[] = FALLBACK_LEADS): RadarFrame[] {
  return leads.map(lead => ({
    kind: 'forecast',
    time: null,
    leadMinutes: lead,
    tileUrl: `${TILES}/hrrr::REFD-F${pad(lead, 4)}-0/{z}/{x}/{y}.png`
  }))
}

/** The run's start time from IEM's metadata; null when it is missing, unreadable or implausible. */
export function parseRunTime(raw: { model_init_utc?: unknown } | null | undefined, now: Date): Date | null {
  if (typeof raw?.model_init_utc !== 'string') return null
  const run = new Date(raw.model_init_utc)
  if (Number.isNaN(run.getTime())) return null
  const age = now.getTime() - run.getTime()
  // A run from the future, or one so old its whole forecast has passed, is not to be trusted.
  if (age < 0 || age > HRRR_LAST_LEAD_MINUTES * 60000) return null
  return run
}

function isoMinute(date: Date): string {
  return `${date.toISOString().slice(0, 16)}Z`
}

export const iemRadar: RadarProvider = {
  async getFrames(): Promise<RadarFrameSet> {
    const now = new Date()
    const start = new Date(now.getTime() - (OBSERVED_WINDOW_MINUTES + SCAN_INTERVAL_MINUTES) * 60000)
    const [scans, runMeta] = await Promise.all([
      fetchUpstream<{ scans?: { ts?: string }[] }>(`${BASE}/json/radar.py`, {
        provider: PROVIDER,
        query: { operation: 'list', product: 'N0Q', radar: 'USCOMP', start: isoMinute(start), end: isoMinute(now) }
      }),
      // Optional: without it the simulation is still shown, labelled by lead time.
      fetchUpstream<{ model_init_utc?: unknown }>(HRRR_RUN, { provider: PROVIDER, timeoutMs: 4000 }).catch((error: Error) => {
        console.warn('[radar] HRRR run time unavailable:', error.message)
        return null
      })
    ])

    const run = parseRunTime(runMeta, now)
    return {
      observed: observedFrames(scans.scans),
      forecast: run ? forecastFrames(run, forecastLeads(run, now)) : unpinnedForecastFrames(),
      forecastRun: run?.toISOString() ?? null,
      forecastNote: run
        ? 'Simulated reflectivity from one run of the HRRR model, shown at the times it forecasts. Real storms will differ in timing and position.'
        : 'Simulated reflectivity from the most recent HRRR model run. Times are lead times from that run, not clock times.',
      observedSource: SOURCES.iemNexrad,
      forecastSource: SOURCES.iemHrrr,
      coverage: [...CONUS_RADAR_BOUNDS],
      fetchedAt: now.toISOString()
    }
  }
}
