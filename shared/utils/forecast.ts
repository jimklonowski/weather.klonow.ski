/**
 * Forecast transformations used by the pages. Pure functions over the normalized model.
 */

import type { ConditionValues, CurrentConditions, DailyForecast, HourlyForecast, Observation } from '../types/weather'
import { localDateKey, minutesSince } from './time'

const HOUR_MS = 3600 * 1000

/**
 * The next `count` hourly steps starting with the hour that contains `now`.
 */
export function upcomingHours(hourly: HourlyForecast[], now: string | number | Date, count: number): HourlyForecast[] {
  const nowMs = new Date(now).getTime()
  const start = hourly.findIndex(hour => new Date(hour.time).getTime() + HOUR_MS > nowMs)
  if (start === -1) return []
  return hourly.slice(start, start + count)
}

/** The hourly step whose hour contains `now`, if the series covers it. */
export function currentHour(hourly: HourlyForecast[], now: string | number | Date): HourlyForecast | null {
  const nowMs = new Date(now).getTime()
  return hourly.find((hour) => {
    const start = new Date(hour.time).getTime()
    return start <= nowMs && nowMs < start + HOUR_MS
  }) ?? null
}

export interface HourGroup {
  /** Local calendar date, `YYYY-MM-DD`. */
  date: string
  hours: HourlyForecast[]
}

/** Groups hourly steps by calendar day in the location's time zone, preserving order. */
export function groupHoursByDay(hourly: HourlyForecast[], timeZone: string): HourGroup[] {
  const groups: HourGroup[] = []
  for (const hour of hourly) {
    const date = localDateKey(hour.time, timeZone)
    const last = groups[groups.length - 1]
    if (last && last.date === date) last.hours.push(hour)
    else groups.push({ date, hours: [hour] })
  }
  return groups
}

export type SunEventKind = 'sunrise' | 'sunset'

/** One row of an hourly table: a forecast step, or a sunrise or sunset that falls among them. */
export type HourlyRow
  = | { kind: 'hour', time: string, hour: HourlyForecast }
    | { kind: SunEventKind, time: string }

/**
 * A run of hourly steps with the sunrises and sunsets inside its span slotted in by time.
 *
 * An event sits after the step whose hour contains it (7:13 goes between 7:00 and 8:00). Events
 * outside the span are left out, so a sunrise that has already passed does not lead a table that
 * starts mid-morning. They are matched by instant, not by `DailyForecast.date`, so it does not
 * matter which daily entry carries them.
 */
export function withSunEvents(hours: HourlyForecast[], daily: DailyForecast[]): HourlyRow[] {
  const first = hours[0]
  const last = hours[hours.length - 1]
  if (!first || !last) return []

  const from = new Date(first.time).getTime()
  const until = new Date(last.time).getTime() + HOUR_MS
  const events: { kind: SunEventKind, time: string, ms: number }[] = []
  for (const day of daily) {
    for (const kind of ['sunrise', 'sunset'] as const) {
      const time = day[kind]
      if (time === null) continue
      const ms = new Date(time).getTime()
      if (ms >= from && ms < until) events.push({ kind, time, ms })
    }
  }
  events.sort((a, b) => a.ms - b.ms)

  const rows: HourlyRow[] = []
  let next = 0
  for (const hour of hours) {
    const start = new Date(hour.time).getTime()
    for (; next < events.length && events[next]!.ms < start; next++) {
      rows.push({ kind: events[next]!.kind, time: events[next]!.time })
    }
    rows.push({ kind: 'hour', time: hour.time, hour })
  }
  for (; next < events.length; next++) {
    rows.push({ kind: events[next]!.kind, time: events[next]!.time })
  }
  return rows
}

/** The daily entry for the local calendar day that contains `now`. */
export function findToday(daily: DailyForecast[], now: string | number | Date, timeZone: string): DailyForecast | null {
  const today = localDateKey(now, timeZone)
  return daily.find(day => day.date === today) ?? null
}

/** Daily entries from today onward (drops days that have fully passed). */
export function upcomingDays(daily: DailyForecast[], now: string | number | Date, timeZone: string, count?: number): DailyForecast[] {
  const today = localDateKey(now, timeZone)
  const days = daily.filter(day => day.date >= today)
  return count === undefined ? days : days.slice(0, count)
}

export interface TemperatureExtent {
  min: number
  max: number
}

/** Lowest low and highest high across a set of days; null when no day has temperatures. */
export function temperatureExtent(daily: DailyForecast[]): TemperatureExtent | null {
  let min = Infinity
  let max = -Infinity
  for (const day of daily) {
    if (day.temperatureMin !== null) min = Math.min(min, day.temperatureMin)
    if (day.temperatureMax !== null) max = Math.max(max, day.temperatureMax)
  }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null
}

/**
 * Position of one day's low–high span within the overall extent, as percentages for a range bar.
 */
export function temperatureRangeBar(day: Pick<DailyForecast, 'temperatureMin' | 'temperatureMax'>, extent: TemperatureExtent | null): { offset: number, width: number } | null {
  if (!extent || day.temperatureMin === null || day.temperatureMax === null) return null
  const span = extent.max - extent.min
  if (span <= 0) return { offset: 0, width: 100 }
  const offset = (day.temperatureMin - extent.min) / span * 100
  const width = (day.temperatureMax - day.temperatureMin) / span * 100
  return { offset: clamp(offset, 0, 100), width: clamp(width, 0, 100 - clamp(offset, 0, 100)) }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Sum of a nullable hourly quantity; null when every step is missing. */
export function sumHourly(hours: HourlyForecast[], field: 'precipitation' | 'snowfall'): number | null {
  let total = 0
  let seen = false
  for (const hour of hours) {
    const value = hour[field]
    if (value !== null) {
      total += value
      seen = true
    }
  }
  return seen ? total : null
}

export type PressureTrend = 'rising' | 'falling' | 'steady'

/**
 * Pressure tendency over the three hours ending at the current hour (falls back to the next
 * three when the series starts at `now`). Changes under 1 hPa read as steady.
 */
export function pressureTrend(hourly: HourlyForecast[], now: string | number | Date): PressureTrend | null {
  const nowMs = new Date(now).getTime()
  const index = hourly.findIndex(hour => new Date(hour.time).getTime() + HOUR_MS > nowMs)
  if (index === -1) return null
  const from = index >= 3 ? hourly[index - 3] : hourly[index]
  const to = index >= 3 ? hourly[index] : hourly[index + 3]
  if (!from || !to || from.pressure === null || to.pressure === null) return null
  const delta = to.pressure - from.pressure
  if (Math.abs(delta) < 1) return 'steady'
  return delta > 0 ? 'rising' : 'falling'
}

/** A station report older than this is not presented as "current". */
export const OBSERVATION_MAX_AGE_MINUTES = 120

export function isUsableObservation(observation: Observation | null | undefined, now: string | number | Date): observation is Observation {
  if (!observation || observation.temperature === null) return false
  const age = minutesSince(observation.time, now)
  return age <= OBSERVATION_MAX_AGE_MINUTES && age >= -15
}

const CONDITION_FIELDS = [
  'temperature', 'apparentTemperature', 'humidity', 'dewPoint', 'pressure', 'windSpeed',
  'windGust', 'windDirection', 'visibility', 'cloudCover', 'precipitation', 'uvIndex'
] as const satisfies readonly (keyof ConditionValues)[]

export type ConditionField = typeof CONDITION_FIELDS[number]

export interface ResolvedCurrent {
  /** The values to display. `kind` says whether the headline numbers were observed. */
  conditions: CurrentConditions
  /** Station the observation came from; null when showing model output. */
  observation: Observation | null
  /** Fields the station did not report, filled from the model. Empty when `kind` is `model`. */
  estimated: ConditionField[]
}

/**
 * Chooses what to present as "current conditions".
 *
 * A recent station report wins; anything it lacks is filled from the model and listed in
 * `estimated` so the UI can mark it. With no usable report the model output is returned as is.
 */
export function resolveCurrent(model: CurrentConditions, observation: Observation | null | undefined, now: string | number | Date): ResolvedCurrent {
  if (!isUsableObservation(observation, now)) {
    return { conditions: model, observation: null, estimated: [] }
  }

  const estimated: ConditionField[] = []
  const merged: CurrentConditions = { ...observation }
  for (const field of CONDITION_FIELDS) {
    if (observation[field] === null && model[field] !== null) {
      merged[field] = model[field]
      estimated.push(field)
    }
  }
  if (observation.condition === 'unknown') merged.condition = model.condition
  if (observation.isDay === null) merged.isDay = model.isDay

  return { conditions: merged, observation, estimated }
}
