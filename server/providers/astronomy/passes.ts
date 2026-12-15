/**
 * Visible passes of the International Space Station, from its published orbit (SGP4).
 *
 * A pass can be seen when three things line up: the station is well above the observer's horizon,
 * the observer is in darkness, and the station itself is still in sunlight. Pure; no I/O.
 */

import { degreesToRadians, ecfToLookAngles, eciToEcf, gstime, jday, json2satrec, propagate, radiansToDegrees, shadowFraction, sunPos } from 'satellite.js'
import type { OMMJsonObject } from 'satellite.js'
import type { Coordinates, SkyDirection, SpaceStationPassEvent } from '../../../shared/types/weather'
import type { OrbitalElements } from '../types'

const SECOND = 1000
const DAY = 24 * 3600 * SECOND

/** Below this the station is lost in haze and behind buildings. */
const MIN_VISIBLE_ELEVATION = 10
/** Only passes that climb this high are listed: they are bright and hard to miss. */
const MIN_PEAK_ELEVATION = 30
const MIN_DURATION_MS = 60 * SECOND
/** Drag makes an orbit go stale; past this age pass times can be off by minutes. */
const MAX_ELEMENT_AGE_MS = 10 * DAY

const OCTANTS: readonly SkyDirection[] = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']

/** Nearest of the eight compass points to a bearing in degrees. */
export function compassOctant(azimuth: number): SkyDirection {
  const normalized = ((azimuth % 360) + 360) % 360
  return OCTANTS[Math.round(normalized / 45) % 8]!
}

interface Sample {
  date: Date
  /** Degrees above the horizon. */
  elevation: number
  azimuth: number
  sunlit: boolean
}

export function spaceStationPasses(
  orbit: OrbitalElements,
  point: Coordinates,
  /** Spans in which the observer's sky is dark enough (Sun at least 6° down). */
  nights: { start: Date, end: Date }[]
): SpaceStationPassEvent[] {
  const epoch = Date.parse(orbit.epoch)
  if (!Number.isFinite(epoch)) return []

  let satrec: ReturnType<typeof json2satrec>
  try {
    satrec = json2satrec(orbit.elements as OMMJsonObject)
  }
  catch {
    return []
  }

  const observer = {
    latitude: degreesToRadians(point.latitude),
    longitude: degreesToRadians(point.longitude),
    height: 0
  }

  const sample = (date: Date): Sample | null => {
    const state = propagate(satrec, date)
    if (!state) return null
    const look = ecfToLookAngles(observer, eciToEcf(state.position, gstime(date)))
    return {
      date,
      elevation: radiansToDegrees(look.elevation),
      azimuth: radiansToDegrees(look.azimuth),
      sunlit: shadowFraction(sunPos(jday(date)).rsun, state.position) < 0.5
    }
  }

  const passes: SpaceStationPassEvent[] = []

  for (const night of nights) {
    const nightStart = night.start.getTime()
    const nightEnd = night.end.getTime()
    if (Math.abs(nightStart - epoch) > MAX_ELEMENT_AGE_MS) continue

    // Coarse pass: find when the station is above the horizon at all.
    const overhead: { start: number, end: number }[] = []
    for (let ms = nightStart; ms <= nightEnd; ms += 60 * SECOND) {
      const at = sample(new Date(ms))
      if (!at || at.elevation <= 0) continue
      const last = overhead[overhead.length - 1]
      if (last && ms - last.end <= 60 * SECOND) last.end = ms
      else overhead.push({ start: ms, end: ms })
    }

    // Fine pass: within each, the stretch that is high enough and sunlit.
    for (const window of overhead) {
      const from = Math.max(nightStart, window.start - 60 * SECOND)
      const until = Math.min(nightEnd, window.end + 60 * SECOND)
      let run: Sample[] = []
      let best: Sample[] = []
      const peak = (samples: Sample[]) => samples.reduce((max, s) => Math.max(max, s.elevation), -90)
      for (let ms = from; ms <= until; ms += 10 * SECOND) {
        const at = sample(new Date(ms))
        if (at && at.elevation >= MIN_VISIBLE_ELEVATION && at.sunlit) {
          run.push(at)
          continue
        }
        if (peak(run) > peak(best)) best = run
        run = []
      }
      if (peak(run) > peak(best)) best = run

      const first = best[0]
      const last = best[best.length - 1]
      if (!first || !last) continue
      if (peak(best) < MIN_PEAK_ELEVATION || last.date.getTime() - first.date.getTime() < MIN_DURATION_MS) continue

      passes.push({
        kind: 'space-station',
        time: first.date.toISOString(),
        start: first.date.toISOString(),
        end: last.date.toISOString(),
        maxElevation: Math.round(peak(best)),
        from: compassOctant(first.azimuth),
        to: compassOctant(last.azimuth)
      })
    }
  }
  return passes
}
