/**
 * What is worth looking up for from a place over the next two days: eclipses, the full moon,
 * meteor showers, close pairings of planets and, given a geomagnetic forecast, aurora.
 *
 * Pure functions over positional astronomy (Astronomy Engine); no I/O. Everything returned has
 * already been narrowed to what the place can actually see: the Moon is up, the sky is dark, the
 * radiant has risen.
 */

import {
  AngleBetween,
  Body,
  EclipseKind,
  Equator,
  GeoMoon,
  Horizon,
  Illumination,
  KM_PER_AU,
  Observer,
  SearchAltitude,
  SearchGlobalSolarEclipse,
  SearchLocalSolarEclipse,
  SearchLunarEclipse,
  SearchMoonPhase,
  SearchRiseSet,
  SearchSunLongitude
} from 'astronomy-engine'
import type {
  AuroraEvent,
  ConjunctionEvent,
  Coordinates,
  FullMoonEvent,
  LunarEclipseEvent,
  MeteorShowerEvent,
  SkyEvent,
  SolarEclipseEvent
} from '../../../shared/types/weather'
import type { KpForecastStep, OrbitalElements } from '../types'
import { compassOctant, spaceStationPasses } from './passes'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** How far ahead events are listed. */
export const SKY_WINDOW_HOURS = 48

export interface TimeSpan {
  start: Date
  end: Date
}

function observerAt(point: Coordinates): Observer {
  return new Observer(point.latitude, point.longitude, 0)
}

/** Where a body is in the observer's sky, degrees, refraction included. */
function horizontal(body: Body, date: Date, observer: Observer): { altitude: number, azimuth: number } {
  const equator = Equator(body, date, observer, true, true)
  return Horizon(date, observer, equator.ra, equator.dec, 'normal')
}

function iso(date: Date): string {
  return date.toISOString()
}

/**
 * The spans inside [from, to] during which the Sun is more than `depression` degrees below the
 * horizon (6 = civil dusk has ended, 12 = properly dark). Handles polar day and night: the result
 * is then empty, or the whole window.
 */
export function darkSpans(point: Coordinates, from: Date, to: Date, depression: number): TimeSpan[] {
  const observer = observerAt(point)
  const spans: TimeSpan[] = []
  let cursor = from
  let dark = horizontal(Body.Sun, from, observer).altitude < -depression

  while (cursor.getTime() < to.getTime()) {
    const limitDays = (to.getTime() - cursor.getTime()) / DAY
    const crossing = SearchAltitude(Body.Sun, observer, dark ? +1 : -1, cursor, limitDays, -depression)
    const edge = crossing && crossing.date.getTime() < to.getTime() ? crossing.date : to
    if (dark && edge.getTime() > cursor.getTime()) spans.push({ start: cursor, end: edge })
    if (edge === to) break
    cursor = new Date(edge.getTime() + 1000)
    dark = !dark
  }
  return spans
}

/** First-to-last sample of `span` for which `test` holds, or null when it never does. */
function visiblePart(span: TimeSpan, stepMs: number, test: (date: Date) => boolean): TimeSpan | null {
  let first: Date | null = null
  let last: Date | null = null
  for (let ms = span.start.getTime(); ms <= span.end.getTime(); ms += stepMs) {
    const date = new Date(ms)
    if (!test(date)) continue
    first ??= date
    last = date
  }
  return first && last ? { start: first, end: last } : null
}

function clampDate(date: Date, span: TimeSpan): Date {
  return new Date(Math.min(span.end.getTime(), Math.max(span.start.getTime(), date.getTime())))
}

function overlaps(a: TimeSpan, b: TimeSpan): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime()
}

// --- Eclipses ------------------------------------------------------------------------------

/** The Moon has to clear trees and rooftops to be worth sending someone outside for. */
const MIN_MOON_ALTITUDE = 3

/**
 * A partial or total lunar eclipse whose umbral phase can be seen from the point during the
 * window. Penumbral eclipses are left out: the dimming is too slight to notice.
 */
export function lunarEclipse(point: Coordinates, from: Date, to: Date): LunarEclipseEvent | null {
  const eclipse = SearchLunarEclipse(new Date(from.getTime() - 6 * HOUR))
  if (eclipse.kind === EclipseKind.Penumbral) return null

  const peak = eclipse.peak.date
  const around = (semiDurationMinutes: number): TimeSpan => ({
    start: new Date(peak.getTime() - semiDurationMinutes * MINUTE),
    end: new Date(peak.getTime() + semiDurationMinutes * MINUTE)
  })
  const umbral = around(eclipse.sd_partial)
  if (!overlaps(umbral, { start: from, end: to })) return null

  const observer = observerAt(point)
  const moonUp = (date: Date) => horizontal(Body.Moon, date, observer).altitude >= MIN_MOON_ALTITUDE
  const seen = visiblePart(umbral, 2 * MINUTE, moonUp)
  if (!seen || seen.end.getTime() <= from.getTime()) return null

  const totality = eclipse.sd_total > 0 ? around(eclipse.sd_total) : null
  const seenTotality = totality && overlaps(totality, seen)
    ? { start: clampDate(totality.start, seen), end: clampDate(totality.end, seen) }
    : null

  return {
    kind: 'lunar-eclipse',
    type: seenTotality ? 'total' : 'partial',
    time: iso(clampDate(peak, seen)),
    start: iso(seen.start),
    end: iso(seen.end),
    totalStart: seenTotality ? iso(seenTotality.start) : null,
    totalEnd: seenTotality ? iso(seenTotality.end) : null,
    obscuration: eclipse.obscuration
  }
}

/** Below this share of the Sun covered, nobody would notice without being told exactly when. */
const MIN_SOLAR_OBSCURATION = 0.02

/** A solar eclipse that can be seen from the point, with the Sun above the horizon, in the window. */
export function solarEclipse(point: Coordinates, from: Date, to: Date): SolarEclipseEvent | null {
  const searchFrom = new Date(from.getTime() - 6 * HOUR)
  // Solar eclipses happen somewhere on Earth a few times a year. Only when one is near is the
  // much longer search for "at this place" worth running.
  const anywhere = SearchGlobalSolarEclipse(searchFrom)
  if (anywhere.peak.date.getTime() > to.getTime() + 6 * HOUR) return null

  const observer = observerAt(point)
  const local = SearchLocalSolarEclipse(searchFrom, observer)
  const whole: TimeSpan = { start: local.partial_begin.time.date, end: local.partial_end.time.date }
  if (!overlaps(whole, { start: from, end: to })) return null

  const sunUp = (date: Date) => horizontal(Body.Sun, date, observer).altitude > 0
  const seen = visiblePart(whole, MINUTE, sunUp)
  if (!seen || seen.end.getTime() <= from.getTime()) return null

  const peak = local.peak.time.date
  const peakSeen = local.peak.altitude > 0
  if (peakSeen && local.obscuration < MIN_SOLAR_OBSCURATION) return null

  const central = local.kind === EclipseKind.Total || local.kind === EclipseKind.Annular
  return {
    kind: 'solar-eclipse',
    type: peakSeen && central ? local.kind as 'total' | 'annular' : 'partial',
    time: iso(clampDate(peak, seen)),
    start: iso(seen.start),
    end: iso(seen.end),
    obscuration: peakSeen ? local.obscuration : null
  }
}

// --- Moon ----------------------------------------------------------------------------------

/**
 * A full moon closer than this (centre to centre) is commonly called a supermoon; it is the
 * definition timeanddate.com uses. There is no official one.
 */
const SUPERMOON_MAX_DISTANCE_KM = 360_000

/**
 * The full moon, pinned to the moonrise nearest the instant of full phase: that is the evening
 * people mean by "full moon tonight". `time` is that moonrise.
 */
export function fullMoon(point: Coordinates, from: Date, to: Date): FullMoonEvent | null {
  const windowDays = (to.getTime() - from.getTime()) / DAY
  const full = SearchMoonPhase(180, new Date(from.getTime() - 18 * HOUR), windowDays + 1.5)
  if (!full) return null
  const fullAt = full.date

  const observer = observerAt(point)
  let rise: Date | null = null
  let cursor = new Date(fullAt.getTime() - 26 * HOUR)
  for (let i = 0; i < 3; i++) {
    const next = SearchRiseSet(Body.Moon, observer, +1, cursor, 2)
    if (!next) break
    if (!rise || Math.abs(next.date.getTime() - fullAt.getTime()) < Math.abs(rise.getTime() - fullAt.getTime())) rise = next.date
    cursor = new Date(next.date.getTime() + MINUTE)
  }
  // Near the poles the Moon can stay up or down for days; there is no "tonight" to point at.
  if (!rise) return null

  const set = SearchRiseSet(Body.Moon, observer, -1, rise, 2)?.date ?? new Date(rise.getTime() + 12 * HOUR)
  if (set.getTime() <= from.getTime() || rise.getTime() >= to.getTime()) return null

  return {
    kind: 'full-moon',
    time: iso(rise),
    start: iso(rise),
    end: iso(set),
    fullAt: iso(fullAt),
    supermoon: GeoMoon(fullAt).Length() * KM_PER_AU < SUPERMOON_MAX_DISTANCE_KM
  }
}

// --- Meteor showers ------------------------------------------------------------------------

interface MeteorShower {
  /** Adjective form: "Geminid meteor shower". */
  name: string
  /** Sun's ecliptic longitude at maximum, degrees: the same point of Earth's orbit every year. */
  solarLongitude: number
  /** Radiant, degrees. */
  rightAscension: number
  declination: number
  zenithalHourlyRate: number
}

/**
 * The major (class I) annual showers. Values from the American Meteor Society's list of major
 * showers, which credits the International Meteor Organization.
 */
export const METEOR_SHOWERS: readonly MeteorShower[] = [
  { name: 'Quadrantid', solarLongitude: 283.25, rightAscension: 230, declination: 49.7, zenithalHourlyRate: 120 },
  { name: 'Lyrid', solarLongitude: 32.3, rightAscension: 272, declination: 33.3, zenithalHourlyRate: 18 },
  { name: 'Eta Aquariid', solarLongitude: 44.3, rightAscension: 337, declination: -1.4, zenithalHourlyRate: 60 },
  { name: 'Southern Delta Aquariid', solarLongitude: 126.9, rightAscension: 340, declination: -16.4, zenithalHourlyRate: 25 },
  { name: 'Perseid', solarLongitude: 140.5, rightAscension: 49.25, declination: 58.1, zenithalHourlyRate: 100 },
  { name: 'Orionid', solarLongitude: 209.5, rightAscension: 96.25, declination: 15.8, zenithalHourlyRate: 20 },
  { name: 'Leonid', solarLongitude: 235.4, rightAscension: 154, declination: 21.8, zenithalHourlyRate: 15 },
  { name: 'Geminid', solarLongitude: 261.85, rightAscension: 113.25, declination: 32.4, zenithalHourlyRate: 120 },
  { name: 'Ursid', solarLongitude: 270.65, rightAscension: 219.5, declination: 75.3, zenithalHourlyRate: 10 }
]

/** A shower is listed for the night nearest its maximum, if that night is within this of it. */
const SHOWER_PEAK_TOLERANCE_MS = 14 * HOUR
/** The radiant must get at least this high for the shower to be worth staying up for. */
const MIN_RADIANT_PEAK_ALTITUDE = 20
/** Meteors are counted as "showing" while the radiant is at least this high. */
const MIN_RADIANT_ALTITUDE = 10

function distanceToSpan(date: Date, span: TimeSpan): number {
  const ms = date.getTime()
  if (ms < span.start.getTime()) return span.start.getTime() - ms
  if (ms > span.end.getTime()) return ms - span.end.getTime()
  return 0
}

/**
 * Showers at their maximum on one of the given nights. `time` is when the radiant is highest in
 * the dark, which is when the most meteors are seen.
 */
export function meteorShowers(point: Coordinates, from: Date, to: Date, nights: TimeSpan[]): MeteorShowerEvent[] {
  if (!nights.length) return []
  const observer = observerAt(point)
  const windowDays = (to.getTime() - from.getTime()) / DAY
  const events: MeteorShowerEvent[] = []

  for (const shower of METEOR_SHOWERS) {
    const peak = SearchSunLongitude(shower.solarLongitude, new Date(from.getTime() - 1.5 * DAY), windowDays + 3)?.date
    if (!peak) continue

    const night = nights.reduce((best, candidate) =>
      distanceToSpan(peak, candidate) < distanceToSpan(peak, best) ? candidate : best)
    if (distanceToSpan(peak, night) > SHOWER_PEAK_TOLERANCE_MS) continue

    const radiantAltitude = (date: Date) =>
      Horizon(date, observer, shower.rightAscension / 15, shower.declination, 'normal').altitude
    let best: { date: Date, altitude: number } | null = null
    for (let ms = night.start.getTime(); ms <= night.end.getTime(); ms += 20 * MINUTE) {
      const date = new Date(ms)
      const altitude = radiantAltitude(date)
      if (!best || altitude > best.altitude) best = { date, altitude }
    }
    if (!best || best.altitude < MIN_RADIANT_PEAK_ALTITUDE) continue

    const showing = visiblePart(night, 20 * MINUTE, date => radiantAltitude(date) >= MIN_RADIANT_ALTITUDE) ?? night
    const moonUp = horizontal(Body.Moon, best.date, observer).altitude > 0

    events.push({
      kind: 'meteor-shower',
      name: shower.name,
      time: iso(best.date),
      start: iso(showing.start),
      end: iso(showing.end),
      peak: iso(peak),
      zenithalHourlyRate: shower.zenithalHourlyRate,
      moonlight: moonUp ? Illumination(Body.Moon, best.date).phase_fraction : 0
    })
  }
  return events
}

// --- Planets -------------------------------------------------------------------------------

const PLANETS = [Body.Mercury, Body.Venus, Body.Mars, Body.Jupiter, Body.Saturn] as const
/** The Moon passes every planet monthly; only its pairings with the two brightest are listed. */
const MOON_PARTNERS: readonly Body[] = [Body.Venus, Body.Jupiter]

/**
 * Two planets this close look like a pair to the eye. Kept tight on purpose: planets drift past
 * each other slowly, and a looser limit would list the same pairing every night for two weeks.
 */
const MAX_PLANET_SEPARATION = 2
const MAX_MOON_SEPARATION = 5
/** Both must be this high when the sky is dark enough to find them. */
const MIN_PAIR_ALTITUDE = 7
/** Sun this far below the horizon: bright planets are out, and the ones near the Sun have not set. */
const PAIR_TWILIGHT_DEPRESSION = 6

/**
 * Close pairings of naked-eye planets (and of the Moon with Venus or Jupiter), judged at dusk
 * and dawn on each day of the window. One event per pair: the first time it can be seen.
 */
export function conjunctions(point: Coordinates, from: Date, to: Date): ConjunctionEvent[] {
  const observer = observerAt(point)
  const windowDays = (to.getTime() - from.getTime()) / DAY

  const twilights: { date: Date, when: 'evening' | 'morning' }[] = []
  for (const [direction, when] of [[-1, 'evening'], [+1, 'morning']] as const) {
    let cursor = from
    for (let i = 0; i < Math.ceil(windowDays) + 1; i++) {
      const limitDays = (to.getTime() - cursor.getTime()) / DAY
      if (limitDays <= 0) break
      const crossing = SearchAltitude(Body.Sun, observer, direction, cursor, limitDays, -PAIR_TWILIGHT_DEPRESSION)
      if (!crossing) break
      twilights.push({ date: crossing.date, when })
      cursor = new Date(crossing.date.getTime() + HOUR)
    }
  }
  twilights.sort((a, b) => a.date.getTime() - b.date.getTime())

  const events: ConjunctionEvent[] = []
  const listed = new Set<string>()

  for (const { date, when } of twilights) {
    const up = [Body.Moon, ...PLANETS].map((body) => {
      const equator = Equator(body, date, observer, true, true)
      const sky = Horizon(date, observer, equator.ra, equator.dec, 'normal')
      return { body, vector: equator.vec, altitude: sky.altitude, azimuth: sky.azimuth }
    }).filter(entry => entry.altitude >= MIN_PAIR_ALTITUDE)

    let closest: { a: typeof up[number], b: typeof up[number], separation: number } | null = null
    for (let i = 0; i < up.length; i++) {
      for (let j = i + 1; j < up.length; j++) {
        const a = up[i]!
        const b = up[j]!
        const withMoon = a.body === Body.Moon
        if (withMoon && !MOON_PARTNERS.includes(b.body)) continue
        const separation = AngleBetween(a.vector, b.vector)
        if (separation > (withMoon ? MAX_MOON_SEPARATION : MAX_PLANET_SEPARATION)) continue
        if (listed.has(`${a.body}+${b.body}`)) continue
        if (!closest || separation < closest.separation) closest = { a, b, separation }
      }
    }
    if (!closest) continue
    listed.add(`${closest.a.body}+${closest.b.body}`)

    // Brightest first; the Moon always leads.
    const brightness = (body: Body) => body === Body.Moon ? -Infinity : Illumination(body, date).mag
    const [first, second] = [closest.a, closest.b].sort((x, y) => brightness(x.body) - brightness(y.body))
    // Evening: look from dusk on. Morning: look in the hour before the sky brightens.
    const start = when === 'evening' ? date : new Date(date.getTime() - 75 * MINUTE)
    const end = when === 'evening' ? new Date(date.getTime() + 75 * MINUTE) : date
    const time = when === 'evening' ? date : new Date(date.getTime() - 30 * MINUTE)

    events.push({
      kind: 'conjunction',
      time: iso(time),
      start: iso(start),
      end: iso(end),
      bodies: [String(first!.body), String(second!.body)],
      separation: Math.round(closest.separation * 10) / 10,
      // The two are a few degrees apart at most, so one bearing serves for both.
      direction: compassOctant(first!.azimuth),
      when
    })
  }
  return events
}

// --- Aurora --------------------------------------------------------------------------------

/**
 * North geomagnetic pole of the centred-dipole model (IGRF, 2020–2025 epochs). It drifts by a few
 * hundredths of a degree a year, far inside the margin this is used with.
 */
const GEOMAGNETIC_POLE = { latitude: 80.7, longitude: -72.7 }

const radians = (degrees: number) => degrees * Math.PI / 180

/** Latitude relative to the geomagnetic pole, which is what decides how far aurora reaches. */
export function geomagneticLatitude(point: Coordinates): number {
  const lat = radians(point.latitude)
  const poleLat = radians(GEOMAGNETIC_POLE.latitude)
  const deltaLon = radians(point.longitude - GEOMAGNETIC_POLE.longitude)
  const sine = Math.sin(lat) * Math.sin(poleLat) + Math.cos(lat) * Math.cos(poleLat) * Math.cos(deltaLon)
  return Math.asin(Math.max(-1, Math.min(1, sine))) * 180 / Math.PI
}

/** Aurora overhead a couple of degrees poleward can still be seen low on the horizon. */
const AURORA_HORIZON_MARGIN = 2
/** Below this the oval is quiet even where it is overhead. */
const AURORA_MIN_KP = 2

/**
 * The planetary K index at which aurora may be seen from the point, or null when even the
 * strongest storm (Kp 9) would not bring it that far. NOAA's rule of thumb: the equatorward edge
 * of the oval sits near 66° geomagnetic latitude at Kp 0 and moves 2° toward the equator per step.
 */
export function auroraKpThreshold(point: Coordinates): number | null {
  const reach = Math.abs(geomagneticLatitude(point)) + AURORA_HORIZON_MARGIN
  const needed = Math.max(AURORA_MIN_KP, (66 - reach) / 2)
  return needed <= 9 ? needed : null
}

/** Hours of real darkness in which the forecast K index is high enough for the point. */
export function auroras(point: Coordinates, forecast: KpForecastStep[], nights: TimeSpan[]): AuroraEvent[] {
  const threshold = auroraKpThreshold(point)
  if (threshold === null) return []
  const hemisphere = geomagneticLatitude(point) >= 0 ? 'north' : 'south'
  const events: AuroraEvent[] = []

  for (const night of nights) {
    let run: { start: Date, end: Date, kp: number } | null = null
    const flush = () => {
      if (run) events.push({ kind: 'aurora', time: iso(run.start), start: iso(run.start), end: iso(run.end), kp: run.kp, hemisphere })
      run = null
    }
    for (const step of forecast) {
      const span: TimeSpan = { start: new Date(step.start), end: new Date(step.end) }
      if (!overlaps(span, night)) continue
      if (step.kp < threshold) {
        flush()
        continue
      }
      const start = clampDate(span.start, night)
      const end = clampDate(span.end, night)
      if (run && start.getTime() - run.end.getTime() <= MINUTE) {
        run.end = end
        run.kp = Math.max(run.kp, step.kp)
      }
      else {
        flush()
        run = { start, end, kp: step.kp }
      }
    }
    flush()
  }
  return events
}

// --- Everything ----------------------------------------------------------------------------

export interface SkyInputs {
  /** Geomagnetic forecast, when it could be loaded. */
  kpForecast?: KpForecastStep[] | null
  /** Orbit of the space station, when it could be loaded. */
  spaceStation?: OrbitalElements | null
}

/** All sky events for the point from `now` on, soonest first. */
export function skyEvents(point: Coordinates, now: Date, inputs: SkyInputs = {}): SkyEvent[] {
  const to = new Date(now.getTime() + SKY_WINDOW_HOURS * HOUR)
  const nights = darkSpans(point, now, to, 12)

  const events: SkyEvent[] = [
    lunarEclipse(point, now, to),
    solarEclipse(point, now, to),
    fullMoon(point, now, to),
    ...meteorShowers(point, now, to, nights),
    ...conjunctions(point, now, to),
    ...(inputs.kpForecast ? auroras(point, inputs.kpForecast, nights) : []),
    // The station shows in twilight, when the ground is dark and it is still in sunlight.
    ...(inputs.spaceStation ? spaceStationPasses(inputs.spaceStation, point, darkSpans(point, now, to, 6)) : [])
  ].filter(event => event !== null)

  return events.sort((a, b) => a.time.localeCompare(b.time))
}
