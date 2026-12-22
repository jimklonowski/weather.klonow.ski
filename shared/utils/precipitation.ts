/**
 * Precipitation read out of the forecast: what counts as a wet hour, how hard it falls over the
 * next few hours, and the spells of rain and snow in the days ahead. Pure functions.
 *
 * Amounts follow the wire units: liquid in mm, snow depth in cm. A step's amounts are for the
 * period *ending* at its `time` (see `HourlyForecast`).
 */

import type { ConditionCode, HourlyForecast, MinutelyPrecipitation } from '../types/weather'
import { isPrecipitating } from './conditions'

const MINUTE = 60_000

/** The provider's fixed ratio between snow depth and the water in it: 7 cm for every 10 mm. */
export const SNOW_CM_PER_MM = 0.7

// --- Hours ---------------------------------------------------------------------------------

export type PrecipitationKind = 'rain' | 'snow' | 'ice' | 'storm'

const ICE: ConditionCode[] = ['freezing-rain', 'freezing-drizzle', 'sleet']
const STORM: ConditionCode[] = ['thunderstorm', 'thunderstorm-hail']
const SNOW: ConditionCode[] = ['snow', 'heavy-snow', 'snow-showers']

export function precipitationKind(step: HourlyForecast): PrecipitationKind {
  if (ICE.includes(step.condition)) return 'ice'
  if (STORM.includes(step.condition)) return 'storm'
  if (SNOW.includes(step.condition)) return 'snow'
  return (step.snowfall ?? 0) >= 0.1 && !isPrecipitating(step.condition) ? 'snow' : 'rain'
}

/** Precipitation is both likely and more than a trace. */
export function isWet(step: HourlyForecast): boolean {
  const amount = step.precipitation ?? 0
  const chance = step.precipitationProbability
  const likely = chance === null ? amount >= 0.2 : chance >= 50 || (chance >= 30 && amount >= 1)
  return likely && (amount >= 0.1 || (step.snowfall ?? 0) > 0 || isPrecipitating(step.condition))
}

/**
 * The liquid part of what fell, mm. Where the forecast does not say, it is the total less the
 * water in the snow.
 */
export function rainAmount(step: { precipitation: number | null, rain?: number | null, snowfall: number | null }): number {
  if (typeof step.rain === 'number') return step.rain
  return Math.max(0, round2((step.precipitation ?? 0) - (step.snowfall ?? 0) / SNOW_CM_PER_MM))
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Rain, snow or both, by where the water went. A dusting at the edge of a rainstorm does not make
 * it a mix: the smaller part has to be at least 15% of the total.
 */
function kindByAmount(rain: number, snowfall: number): 'rain' | 'snow' | 'mix' {
  const snowWater = snowfall / SNOW_CM_PER_MM
  const all = rain + snowWater
  if (all <= 0) return 'rain'
  const share = snowWater / all
  return share >= 0.85 ? 'snow' : share <= 0.15 ? 'rain' : 'mix'
}

// --- The next few hours, in 15-minute steps -------------------------------------------------

export type Intensity = 'light' | 'moderate' | 'heavy'

/** Rates at which light turns moderate and moderate turns heavy. Rain in mm/h, snow in cm/h. */
const RAIN_RATES = [2.5, 7.6] as const
const SNOW_RATES = [1, 2.5] as const

/** 15-minute steps shown: three hours. */
export const NOWCAST_STEPS = 12

/** Fewer steps than this ahead of `now` and the data is too stale to draw. */
const NOWCAST_MIN_STEPS = 4

/** Under both of these in all the steps together there is nothing to show: mm of water, cm of snow. */
const NOWCAST_MIN_LIQUID = 0.2
const NOWCAST_MIN_SNOW = 0.1

export interface NowcastStep {
  start: number
  end: number
  /** What falls in the 15 minutes: all of it as liquid, mm, and the snow depth, cm. */
  precipitation: number
  snowfall: number
  /** Null for a dry step. */
  kind: 'rain' | 'snow' | null
  intensity: Intensity | null
  /** Bar height from 0 to 1: a third of the scale each for light, moderate and heavy. */
  level: number
}

export interface Nowcast {
  steps: NowcastStep[]
  kind: 'rain' | 'snow' | 'mix'
  /** Liquid rain, mm, and snow depth, cm, over all the steps. */
  rain: number
  snowfall: number
  /** The hardest it falls; the earliest such step. */
  peak: NowcastStep
  /** When it begins; null when it is already falling in the first step. */
  starts: number | null
  /** When the last of it ends; null when it is still falling in the last step. */
  stops: number | null
}

function intensityOf(rate: number, [moderate, heavy]: readonly [number, number]): { intensity: Intensity, level: number } {
  // The lightest drizzle still gets a bar that can be seen.
  if (rate < moderate) return { intensity: 'light', level: Math.max(0.06, rate / moderate / 3) }
  if (rate < heavy) return { intensity: 'moderate', level: (1 + (rate - moderate) / (heavy - moderate)) / 3 }
  // Three times the heavy threshold fills the scale.
  return { intensity: 'heavy', level: (2 + Math.min(1, (rate - heavy) / (heavy * 2))) / 3 }
}

/**
 * The 15-minute steps from the one in progress on, graded by how hard it falls. Null when nothing
 * is expected in them, or when the data no longer reaches far enough ahead to say.
 */
export function nowcast(minutely: MinutelyPrecipitation[], now: string | number | Date, count = NOWCAST_STEPS): Nowcast | null {
  const nowMs = new Date(now).getTime()
  const ahead = minutely
    .map(step => ({ end: new Date(step.time).getTime(), step }))
    .filter(entry => entry.end > nowMs)
    .sort((a, b) => a.end - b.end)
    .slice(0, count)
  if (ahead.length < NOWCAST_MIN_STEPS) return null

  const steps = ahead.map(({ end, step }): NowcastStep => {
    const start = end - 15 * MINUTE
    const precipitation = step.precipitation ?? 0
    const snowfall = step.snowfall ?? 0
    if (precipitation < 0.1 && snowfall <= 0) return { start, end, precipitation: 0, snowfall: 0, kind: null, intensity: null, level: 0 }
    // Snow when at least half the water came down as snow.
    const snow = snowfall > 0 && snowfall / SNOW_CM_PER_MM >= precipitation / 2
    const graded = snow ? intensityOf(snowfall * 4, SNOW_RATES) : intensityOf(precipitation * 4, RAIN_RATES)
    return { start, end, precipitation, snowfall, kind: snow ? 'snow' : 'rain', ...graded }
  })

  const wet = steps.filter(step => step.kind !== null)
  const first = wet[0]
  const last = wet[wet.length - 1]
  if (!first || !last) return null

  const rain = round2(wet.reduce((sum, step) => sum + rainAmount({ precipitation: step.precipitation, snowfall: step.snowfall }), 0))
  const snowfall = round2(wet.reduce((sum, step) => sum + step.snowfall, 0))
  // One stray quarter hour of the least the model can report is not worth a chart.
  const liquid = wet.reduce((sum, step) => sum + step.precipitation, 0)
  if (liquid < NOWCAST_MIN_LIQUID && snowfall < NOWCAST_MIN_SNOW) return null

  return {
    steps,
    kind: kindByAmount(rain, snowfall),
    rain,
    snowfall,
    peak: wet.reduce((peak, step) => step.level > peak.level ? step : peak, first),
    starts: steps[0]!.kind === null ? first.start : null,
    stops: steps[steps.length - 1]!.kind === null ? last.end : null
  }
}

// --- Rain and snow in the days ahead --------------------------------------------------------

export type PrecipitationEventKind = 'rain' | 'snow' | 'mix' | 'ice' | 'storm'

export interface PrecipitationEvent {
  start: number
  end: number
  kind: PrecipitationEventKind
  /** Liquid rain, mm, and snow depth, cm, from start to end. */
  rain: number
  snowfall: number
  /** The highest hourly chance in it, when the forecast gives one. */
  probability: number | null
  /** Already under way. */
  ongoing: boolean
  /** Still going where the forecast ends, so the totals are only the part in view. */
  open: boolean
}

/** Dry hours a spell can hold and still be one event: a lull, not an ending. */
const MAX_LULL_HOURS = 2

/** Below both of these an event is too slight to list: 0.25 mm of rain, 0.1 cm of snow. */
const MIN_EVENT_RAIN = 0.25
const MIN_EVENT_SNOW = 0.1

/**
 * The spells of likely rain and snow from `now` to the end of the hourly forecast, each with what
 * it adds up to. Hours count as wet by the same test the heads-up notes use.
 */
export function precipitationEvents(hourly: HourlyForecast[], now: string | number | Date): PrecipitationEvent[] {
  const nowMs = new Date(now).getTime()
  const hours: { start: number, end: number, over: HourlyForecast, wet: boolean }[] = []
  for (let i = 0; i + 1 < hourly.length; i++) {
    const over = hourly[i + 1]!
    const end = new Date(over.time).getTime()
    if (end > nowMs) hours.push({ start: new Date(hourly[i]!.time).getTime(), end, over, wet: isWet(over) })
  }

  // Close the lulls: dry hours with wet ones on both sides, no more than the limit apart.
  const bridged = hours.map(hour => hour.wet)
  let lastWet = -1
  hours.forEach((hour, i) => {
    if (!hour.wet) return
    if (lastWet >= 0 && i - lastWet - 1 <= MAX_LULL_HOURS) bridged.fill(true, lastWet + 1, i)
    lastWet = i
  })

  const events: PrecipitationEvent[] = []
  for (let i = 0; i < hours.length; i++) {
    if (!bridged[i]) continue
    let j = i
    while (j + 1 < hours.length && bridged[j + 1]) j++
    const span = hours.slice(i, j + 1)
    const kinds = span.filter(hour => hour.wet).map(hour => precipitationKind(hour.over))
    const rain = round2(span.reduce((sum, hour) => sum + rainAmount(hour.over), 0))
    const snowfall = round2(span.reduce((sum, hour) => sum + (hour.over.snowfall ?? 0), 0))
    const chances = span.map(hour => hour.over.precipitationProbability).filter(chance => chance !== null)
    const kind = kinds.includes('ice') ? 'ice' : kinds.includes('storm') ? 'storm' : kindByAmount(rain, snowfall)

    if (kind === 'ice' || kind === 'storm' || rain >= MIN_EVENT_RAIN || snowfall >= MIN_EVENT_SNOW) {
      events.push({
        start: span[0]!.start,
        end: span[span.length - 1]!.end,
        kind,
        rain,
        snowfall,
        probability: chances.length ? Math.max(...chances) : null,
        ongoing: span[0]!.start <= nowMs,
        open: j === hours.length - 1
      })
    }
    i = j
  }
  return events
}
