/**
 * Heads-ups: short, plain-language notes about what the forecast means for the next day or so
 * ("rain starts around 2 PM", "much colder tomorrow", "full moon tonight").
 *
 * They are derived here, from the same normalized data the rest of the page shows, and are not
 * official alerts: those come from the weather service and are shown separately. Every rule and
 * threshold lives in this file. Pure functions; thresholds are in wire units (°C, km/h, mm, cm, m).
 */

import type {
  AirQuality,
  ConditionCode,
  ConditionValues,
  DailyForecast,
  Forecast,
  HourlyForecast,
  SkyDirection,
  SkyEvent,
  WeatherAlert
} from '../types/weather'
import { conditionLabel, isPrecipitating } from './conditions'
import { formatHour, formatTime, formatWeekday, localDateKey, localHour } from './time'
import type { ClockFormat, UnitPreferences } from './units'
import {
  convertTemperature,
  formatDistance,
  formatDuration,
  formatPrecipitation,
  formatSnowfall,
  formatTemperature,
  formatWindSpeed,
  roundTo,
  usAqiCategory
} from './units'

export type HeadsUpKind
  = | 'rain'
    | 'dry-window'
    | 'snow'
    | 'ice'
    | 'storms'
    | 'temperature-drop'
    | 'temperature-rise'
    | 'tomorrow-change'
    | 'yesterday-change'
    | 'freeze'
    | 'wind-chill'
    | 'heat'
    | 'wind'
    | 'uv'
    | 'fog'
    | 'air-quality'
    | 'early-sunset'
    | 'nice-day'
    | 'open-windows'
    | 'weekend'
    | 'big-change'
    | 'snow-ahead'
    | SkyEvent['kind']

/** `warning` = act on it; `notice` = worth knowing; `good` = good news; `sky` = something to look at. */
export type HeadsUpTone = 'warning' | 'notice' | 'good' | 'sky'

export interface HeadsUp {
  /** At most one heads-up of each kind is produced, so this also serves as a key. */
  kind: HeadsUpKind
  tone: HeadsUpTone
  /** Higher is more important. The list comes back sorted by it. */
  priority: number
  title: string
  detail: string | null
}

type TimeInput = string | number | Date

/** Formatting in the visitor's units and clock, and the location's time zone. */
export interface HeadsUpFormat {
  timeZone: string
  /** `46°` */
  temperature(celsius: number): string
  /** The rounded number that `temperature` shows, for stating differences that add up. */
  degrees(celsius: number): number
  wind(kmh: number): string
  precipitation(mm: number): string
  snowfall(cm: number): string
  distance(metres: number): string
  /** `2 PM` */
  hour(time: TimeInput): string
  /** `2:14 PM` */
  time(time: TimeInput): string
}

export function createHeadsUpFormat(units: UnitPreferences, clock: ClockFormat, timeZone: string): HeadsUpFormat {
  return {
    timeZone,
    temperature: celsius => formatTemperature(celsius, units.temperature),
    degrees: celsius => roundTo(convertTemperature(celsius, units.temperature)),
    wind: kmh => formatWindSpeed(kmh, units.wind),
    precipitation: mm => formatPrecipitation(mm, units.precipitation),
    snowfall: cm => formatSnowfall(cm, units.precipitation),
    distance: metres => formatDistance(metres, units.distance),
    hour: time => formatHour(time, timeZone, clock),
    time: time => formatTime(time, timeZone, clock)
  }
}

export interface HeadsUpInput {
  forecast: Forecast
  /**
   * The conditions the page presents as current (a station report where one is used), so that
   * "64° now" in a heads-up matches the big number above it. Defaults to the model's.
   */
  current?: ConditionValues | null
  airQuality: AirQuality | null
  /** Active official alerts. A heads-up that would only repeat one is left out. */
  alerts: WeatherAlert[]
  sky: SkyEvent[]
  now: TimeInput
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE

// --- Thresholds ----------------------------------------------------------------------------

/** How far ahead the hour-by-hour rules look. */
const LOOKAHEAD_HOURS = 18
/** Precipitation, wind and feels-like rules only speak about the next half day. */
const NEAR_HOURS = 12

const RULES = {
  /** A fall of at least this much within the day, ending no warmer than `coolEnough`, is a jacket. */
  temperatureDrop: { change: 8, withinHours: 10, coolEnough: 16, alreadyCold: 5 },
  /** A cold start followed by a rise of at least this much: dress in layers. */
  temperatureRise: { change: 11, withinHours: 10, coldStart: 12 },
  /** Day-to-day change in the high worth mentioning. */
  dayToDayChange: 6,
  /** A change later in the week has to be bigger to be worth a line today. */
  bigChange: 8,
  /** Feels-like at or below this, with wind taking off at least `windEffect`. */
  windChill: { feelsLike: -15, severe: -25, windEffect: 3 },
  heat: { feelsLike: 35, severe: 40 },
  gust: { strong: 60, severe: 80 },
  /** UV index of 8 is "very high" on the WHO scale. */
  uv: { veryHigh: 8, extreme: 11 },
  /** Dense fog, metres. */
  fogVisibility: 1000,
  /** US AQI above 100 is "unhealthy for sensitive groups"; above 150, for everyone. */
  airQuality: { sensitive: 101, unhealthy: 151 },
  /** Sunset is only called out when the day is shorter than this (seconds) and it is close. */
  earlySunset: { daylight: 10 * 3600, withinHours: 3 },
  niceDay: { low: 18, high: 27, rainChance: 25, gust: 45 },
  openWindows: { hotDay: 26, coolLow: 12, coolHigh: 19, dewPoint: 15, gust: 45 },
  /** Centimetres of snow in a day for a "snow on Wednesday" line. */
  snowAhead: 5,
  /** Cloud cover above this hides the sky. */
  cloudy: 70
} as const

const PRIORITY: Record<HeadsUpKind, number> = {
  'ice': 95,
  'storms': 90,
  'snow': 85,
  'wind-chill': 80,
  'heat': 80,
  'rain': 75,
  'wind': 70,
  'air-quality': 68,
  'fog': 65,
  'solar-eclipse': 63,
  'lunar-eclipse': 62,
  'freeze': 60,
  'temperature-drop': 58,
  'dry-window': 54,
  'tomorrow-change': 50,
  'uv': 48,
  'aurora': 46,
  'yesterday-change': 45,
  'temperature-rise': 44,
  'snow-ahead': 42,
  'big-change': 40,
  'weekend': 38,
  'open-windows': 35,
  'nice-day': 34,
  'meteor-shower': 30,
  'space-station': 28,
  'conjunction': 26,
  'full-moon': 24,
  'early-sunset': 20
}

// --- Time phrases --------------------------------------------------------------------------

interface Clock {
  now: number
  timeZone: string
  today: string
  tomorrow: string
  format: HeadsUpFormat
}

function isTomorrow(clock: Clock, time: number): boolean {
  return localDateKey(time, clock.timeZone) === clock.tomorrow
}

/** `2 PM`, or `7 AM tomorrow`. */
function hourLabel(clock: Clock, time: number): string {
  return `${clock.format.hour(time)}${isTomorrow(clock, time) ? ' tomorrow' : ''}`
}

/** `2:14 PM`, or `7:02 AM tomorrow`. */
function timeLabel(clock: Clock, time: number): string {
  return `${clock.format.time(time)}${isTomorrow(clock, time) ? ' tomorrow' : ''}`
}

/** `this afternoon`, `tonight`, `overnight`, `tomorrow morning`. */
function dayPart(clock: Clock, time: number): string {
  const hour = localHour(time, clock.timeZone)
  if (isTomorrow(clock, time)) {
    if (hour < 5) return 'overnight'
    if (hour < 12) return 'tomorrow morning'
    if (hour < 17) return 'tomorrow afternoon'
    return hour < 21 ? 'tomorrow evening' : 'tomorrow night'
  }
  if (hour < 5) return 'early this morning'
  if (hour < 12) return 'this morning'
  if (hour < 17) return 'this afternoon'
  return hour < 21 ? 'this evening' : 'tonight'
}

/** The calendar date of the evening a time belongs to: 2 AM counts as the night before. */
function nightOf(clock: Clock, time: number): string {
  return localDateKey(time - 6 * HOUR, clock.timeZone)
}

/** `tonight` or `tomorrow night` for a time after dark; null when it is further off. */
function nightLabel(clock: Clock, time: number): string | null {
  const night = nightOf(clock, time)
  if (night === nightOf(clock, clock.now)) return 'tonight'
  return night === nightOf(clock, clock.now + 24 * HOUR) ? 'tomorrow night' : null
}

/** `about 25 minutes`, to the nearest five. */
function minutesLabel(ms: number): string {
  return `about ${Math.max(5, Math.round(ms / MINUTE / 5) * 5)} minutes`
}

function midday(day: DailyForecast): number {
  return new Date(day.time).getTime() + 12 * HOUR
}

const DIRECTION_WORDS: Record<SkyDirection, string> = {
  N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest'
}

function sentence(...parts: (string | null | false | undefined)[]): string | null {
  const text = parts.filter(Boolean).join(' ')
  return text || null
}

// --- Hour-by-hour view ---------------------------------------------------------------------

/**
 * One clock hour ahead. Instantaneous values (temperature, wind) are read at its start; the
 * precipitation fields come from the step at its end, because the model reports them for the
 * hour just finished.
 */
interface Interval {
  start: number
  end: number
  at: HourlyForecast
  over: HourlyForecast
}

/** The next `count` hours, starting with the one that contains `now`. */
function upcomingIntervals(hourly: HourlyForecast[], now: number, count: number): Interval[] {
  const intervals: Interval[] = []
  for (let i = 0; i + 1 < hourly.length && intervals.length < count; i++) {
    const end = new Date(hourly[i + 1]!.time).getTime()
    if (end <= now) continue
    intervals.push({ start: new Date(hourly[i]!.time).getTime(), end, at: hourly[i]!, over: hourly[i + 1]! })
  }
  return intervals
}

type PrecipitationKind = 'rain' | 'snow' | 'ice' | 'storm'

const ICE: ConditionCode[] = ['freezing-rain', 'freezing-drizzle', 'sleet']
const STORM: ConditionCode[] = ['thunderstorm', 'thunderstorm-hail']
const SNOW: ConditionCode[] = ['snow', 'heavy-snow', 'snow-showers']

function precipitationKind(step: HourlyForecast): PrecipitationKind {
  if (ICE.includes(step.condition)) return 'ice'
  if (STORM.includes(step.condition)) return 'storm'
  if (SNOW.includes(step.condition)) return 'snow'
  return (step.snowfall ?? 0) >= 0.1 && !isPrecipitating(step.condition) ? 'snow' : 'rain'
}

/** Precipitation is both likely and more than a trace. */
function isWet(step: HourlyForecast): boolean {
  const amount = step.precipitation ?? 0
  const chance = step.precipitationProbability
  const likely = chance === null ? amount >= 0.2 : chance >= 50 || (chance >= 30 && amount >= 1)
  return likely && (amount >= 0.1 || (step.snowfall ?? 0) > 0 || isPrecipitating(step.condition))
}

interface Spell {
  wet: boolean
  hours: Interval[]
  start: number
  end: number
  /** The spell runs to the end of what was looked at; when it really ends is not known. */
  open: boolean
}

/** Splits the hours ahead into wet and dry spells. One dry hour inside rain does not end it. */
function spells(intervals: Interval[]): Spell[] {
  const wet = intervals.map(interval => isWet(interval.over))
  for (let i = 1; i + 1 < wet.length; i++) {
    if (!wet[i] && wet[i - 1] && wet[i + 1]) wet[i] = true
  }
  const result: Spell[] = []
  intervals.forEach((interval, i) => {
    const last = result[result.length - 1]
    if (last && last.wet === wet[i]) {
      last.hours.push(interval)
      last.end = interval.end
    }
    else {
      result.push({ wet: wet[i]!, hours: [interval], start: interval.start, end: interval.end, open: false })
    }
  })
  const final = result[result.length - 1]
  if (final) final.open = true
  return result
}

function spellKind(spell: Spell): PrecipitationKind {
  const kinds = spell.hours.filter(hour => isWet(hour.over)).map(hour => precipitationKind(hour.over))
  if (kinds.includes('ice')) return 'ice'
  if (kinds.includes('storm')) return 'storm'
  return kinds.filter(kind => kind === 'snow').length * 2 >= kinds.length && kinds.includes('snow') ? 'snow' : 'rain'
}

function total(spell: Spell, field: 'precipitation' | 'snowfall'): number {
  return spell.hours.reduce((sum, hour) => sum + (hour.over[field] ?? 0), 0)
}

/**
 * Whether precipitation is falling at this moment, from the best evidence there is: what the page
 * shows as current conditions (a station report, where there is one), then the 15-minute model.
 */
function precipitatingNow(forecast: Forecast, current: ConditionValues, now: number): boolean {
  if (current.condition !== 'unknown' && isPrecipitating(current.condition)) return true
  const step = forecast.minutely.find((entry) => {
    const end = new Date(entry.time).getTime()
    return end - 15 * MINUTE <= now && now < end
  })
  if (step && step.precipitation !== null) return step.precipitation >= 0.1
  return (current.precipitation ?? 0) > 0
}

/**
 * Minutes until 15-minute precipitation starts (when dry) or stops for at least 45 minutes (when
 * wet), within the next hour and a half. Null when the data does not reach or does not say.
 */
function minutesUntilChange(forecast: Forecast, now: number, wetNow: boolean): number | null {
  const ahead = forecast.minutely
    .map(step => ({ start: new Date(step.time).getTime() - 15 * MINUTE, wet: (step.precipitation ?? 0) >= 0.1, known: step.precipitation !== null }))
    .filter(step => step.start > now && step.start - now <= 90 * MINUTE)
  if (ahead.length < 3 || ahead.some(step => !step.known)) return null

  if (!wetNow) {
    const first = ahead.find(step => step.wet)
    return first ? first.start - now : null
  }
  for (let i = 0; i + 2 < ahead.length; i++) {
    if (!ahead[i]!.wet && !ahead[i + 1]!.wet && !ahead[i + 2]!.wet) return ahead[i]!.start - now
  }
  return null
}

// --- Rules: precipitation ------------------------------------------------------------------

type Emit = (kind: HeadsUpKind, tone: HeadsUpTone, title: string, detail?: string | null) => void

interface Context {
  input: HeadsUpInput
  clock: Clock
  forecast: Forecast
  current: ConditionValues
  /** The hours ahead, starting with the current one. */
  hours: Interval[]
  today: DailyForecast | null
  emit: Emit
}

function precipitationRules(context: Context): void {
  const { clock, forecast, emit } = context
  const { format, now } = clock
  const all = spells(context.hours)
  const first = all[0]
  if (!first) return

  const wetNow = first.wet && precipitatingNow(forecast, context.current, now)
  const soon = minutesUntilChange(forecast, now, wetNow)

  /** `until about 6 PM`, or nothing when the spell outlasts the lookahead. */
  const until = (spell: Spell) => spell.open ? null : `until about ${hourLabel(clock, spell.end)}`

  const stormSpan = (spell: Spell) => {
    const stormy = spell.hours.filter(hour => isWet(hour.over) && precipitationKind(hour.over) === 'storm')
    return stormy.length ? { start: stormy[0]!.start, end: stormy[stormy.length - 1]!.end } : null
  }

  /** `when` reads after "starts": "around 2 PM", "within the hour", "in about 25 minutes". */
  const describeStart = (spell: Spell, when: string) => {
    const kind = spellKind(spell)
    const rain = total(spell, 'precipitation')
    const snow = total(spell, 'snowfall')

    if (kind === 'ice') {
      const label = spell.hours.some(hour => hour.over.condition === 'sleet') ? 'Wintry mix' : 'Freezing rain'
      emit('ice', 'warning', `${label} starts ${when}`, sentence('Roads and sidewalks may turn icy.', until(spell) && `It lasts ${until(spell)}.`))
    }
    else if (kind === 'storm') {
      const storms = stormSpan(spell)!
      const window = storms.end - storms.start <= HOUR
        ? `around ${hourLabel(clock, storms.start)}`
        : `from ${format.hour(storms.start)} to ${hourLabel(clock, storms.end)}`
      emit('storms', 'warning', `Thunderstorms likely ${window}`, sentence(
        storms.start > spell.start && `Rain starts ${when}.`,
        'Head indoors when you hear thunder.'
      ))
    }
    else if (kind === 'snow') {
      const light = snow < 0.5
      emit('snow', light ? 'notice' : 'warning', `${light ? 'Light snow' : 'Snow'} starts ${when}`, light
        ? 'Little or no accumulation expected.'
        : sentence(`About ${format.snowfall(snow)}`, spell.open ? 'expected, with more to follow.' : `by ${hourLabel(clock, spell.end)}.`))
    }
    else {
      const light = rain < 1
      emit('rain', 'notice', light ? `A few showers ${when}` : `Rain starts ${when}`, sentence(
        'Bring an umbrella.',
        !light && (spell.open ? `About ${format.precipitation(rain)} expected, and it keeps going.` : `It lasts ${until(spell)}, with about ${format.precipitation(rain)} expected.`)
      ))
    }
  }

  if (!wetNow) {
    // Dry at the moment: is something on the way?
    const next = first.wet ? first : all[1]
    if (!next || !next.wet || next.start - now > NEAR_HOURS * HOUR) return
    // The 15-minute data only refines a start the hourly forecast also sees coming.
    const minutes = soon !== null && next.start - now <= 90 * MINUTE ? soon : null
    describeStart(next, minutes !== null
      ? `in ${minutesLabel(minutes)}`
      : next.start <= now ? 'within the hour' : `around ${hourLabel(clock, next.start)}`)
    return
  }

  // Falling now: when does it stop, and is there a gap worth planning around?
  const kind = spellKind(first)
  const noun = kind === 'snow' ? 'Snow' : kind === 'ice' ? 'Icy mix' : 'Rain'
  const tone: HeadsUpTone = kind === 'rain' ? 'notice' : 'warning'
  const target: HeadsUpKind = kind === 'snow' ? 'snow' : kind === 'ice' ? 'ice' : 'rain'
  const more = kind === 'snow' ? total(first, 'snowfall') : total(first, 'precipitation')
  const amount = kind === 'snow' ? format.snowfall(more) : format.precipitation(more)

  const storms = stormSpan(first)
  if (storms) {
    emit('storms', 'warning', `Thunderstorms possible until about ${hourLabel(clock, storms.end)}`, 'Head indoors when you hear thunder.')
  }

  const gap = all[1]
  const after = all[2]
  if (first.open || !gap) {
    // No end in sight. Only worth a line when it adds up to something.
    if (kind === 'snow' ? more >= 2 : more >= 15) {
      emit(target, tone, `No break in the ${noun.toLowerCase()} before ${hourLabel(clock, first.end)}`, `About ${amount} more expected by then.`)
    }
    return
  }

  const gapHours = gap.hours.length
  const gapStartHour = localHour(gap.start, clock.timeZone)
  if (after?.wet && !gap.open && gapHours >= 2 && gapHours <= 6 && gapStartHour >= 6 && gapStartHour <= 20) {
    emit('dry-window', 'good', `Dry from about ${format.hour(gap.start)} to ${hourLabel(clock, gap.end)}`,
      `${spellKind(after) === 'snow' ? 'Snow' : 'Rain'} returns after that.`)
    return
  }

  const endsAt = soon !== null && first.end - now <= 2 * HOUR ? `stops in ${minutesLabel(soon)}` : `ends around ${hourLabel(clock, first.end)}`
  emit(target, kind === 'rain' ? 'good' : tone, `${noun} ${endsAt}`, kind === 'snow' && more >= 0.5 ? `About ${amount} more before then.` : null)
}

// --- Rules: temperature and comfort ---------------------------------------------------------

function temperatureRules(context: Context): void {
  const { clock, forecast, hours, today, emit } = context
  const { format, now, timeZone } = clock
  const nowHour = localHour(now, timeZone)
  const base = context.current.temperature ?? hours[0]?.at.temperature ?? null

  // Swings within the day. Not at night: cooling off after dark is not news.
  if (base !== null && nowHour >= 5 && nowHour < 22) {
    const ahead = hours
      .map(hour => hour.at)
      .filter((step): step is HourlyForecast & { temperature: number } => {
        const time = new Date(step.time).getTime()
        return step.temperature !== null && time > now + HOUR && time <= now + RULES.temperatureDrop.withinHours * HOUR
          && localDateKey(time, timeZone) === clock.today && localHour(time, timeZone) <= 22
      })
    const coldest = ahead.reduce<typeof ahead[number] | null>((low, step) => !low || step.temperature < low.temperature ? step : low, null)
    const warmest = ahead.reduce<typeof ahead[number] | null>((high, step) => !high || step.temperature > high.temperature ? step : high, null)

    if (coldest && base - coldest.temperature >= RULES.temperatureDrop.change && coldest.temperature <= RULES.temperatureDrop.coolEnough) {
      // Name the hour by which most of the fall has happened, not the very bottom of it.
      const by = ahead.find(step => base - step.temperature >= (base - coldest.temperature) * 0.8) ?? coldest
      const degrees = format.degrees(base) - format.degrees(by.temperature)
      // Anyone out in near-freezing air already has a jacket on.
      const advice = base <= RULES.temperatureDrop.alreadyCold ? 'Add a layer' : 'Bring a jacket'
      emit('temperature-drop', 'notice', `About ${degrees}° colder by ${format.hour(by.time)}`,
        `${advice}: ${format.temperature(base)} now, ${format.temperature(by.temperature)} then.`)
    }
    else if (warmest && warmest.temperature - base >= RULES.temperatureRise.change && base <= RULES.temperatureRise.coldStart) {
      const degrees = format.degrees(warmest.temperature) - format.degrees(base)
      emit('temperature-rise', 'notice', `About ${degrees}° warmer by ${format.hour(warmest.time)}`,
        `Dress in layers: ${format.temperature(base)} now, ${format.temperature(warmest.temperature)} then.`)
    }
  }

  // Day against day.
  const daily = forecast.daily
  const index = today ? daily.indexOf(today) : -1
  const yesterday = index > 0 ? daily[index - 1]! : null
  const tomorrow = index >= 0 ? daily[index + 1] ?? null : null
  const high = today?.temperatureMax ?? null

  if (high !== null && tomorrow?.temperatureMax != null && Math.abs(tomorrow.temperatureMax - high) >= RULES.dayToDayChange) {
    const colder = tomorrow.temperatureMax < high
    emit('tomorrow-change', 'notice', `Much ${colder ? 'colder' : 'warmer'} tomorrow`,
      `High of ${format.temperature(tomorrow.temperatureMax)}, ${colder ? 'down' : 'up'} from ${format.temperature(high)} today.`)
  }
  // A getting-dressed cue, so only while the day is still ahead.
  if (high !== null && yesterday?.temperatureMax != null && nowHour < 15 && Math.abs(high - yesterday.temperatureMax) >= RULES.dayToDayChange) {
    const colder = high < yesterday.temperatureMax
    const degrees = Math.abs(format.degrees(high) - format.degrees(yesterday.temperatureMax))
    emit('yesterday-change', 'notice', `${colder ? 'Colder' : 'Warmer'} than yesterday`,
      `High of ${format.temperature(high)} today, ${degrees}° ${colder ? 'lower' : 'higher'} than yesterday.`)
  }

  // The first freeze after a spell without one: none yesterday, none so far today.
  const upcoming = hours.map(hour => hour.at).filter(step => step.temperature !== null && new Date(step.time).getTime() > now)
  const earlierToday = forecast.hourly.filter((step) => {
    const time = new Date(step.time).getTime()
    return step.temperature !== null && time <= now && localDateKey(time, timeZone) === clock.today
  })
  const frostFree = yesterday?.temperatureMin != null && yesterday.temperatureMin > 0.5
    && earlierToday.every(step => step.temperature! > 0.5)
  const lowest = upcoming.reduce<HourlyForecast | null>((low, step) => !low || step.temperature! < low.temperature! ? step : low, null)
  if (lowest && lowest.temperature! <= 0 && frostFree) {
    const firstBelow = upcoming.find(step => step.temperature! <= 0)!
    const firstBelowAt = new Date(firstBelow.time).getTime()
    const lowestAt = new Date(lowest.time).getTime()
    emit('freeze', 'notice', `Dropping below freezing ${dayPart(clock, firstBelowAt)}`,
      `Low of ${format.temperature(lowest.temperature!)} around ${hourLabel(clock, lowestAt)}. Cover tender plants and watch for icy patches.`)
  }

  // Feels-like extremes in the next half day.
  const near = hours.slice(0, NEAR_HOURS).map(hour => hour.at).filter(step => step.apparentTemperature !== null)
  const bitter = near.reduce<HourlyForecast | null>((low, step) => !low || step.apparentTemperature! < low.apparentTemperature! ? step : low, null)
  const sweltering = near.reduce<HourlyForecast | null>((high, step) => !high || step.apparentTemperature! > high.apparentTemperature! ? step : high, null)

  if (bitter && bitter.apparentTemperature! <= RULES.windChill.feelsLike
    && bitter.temperature !== null && bitter.temperature - bitter.apparentTemperature! >= RULES.windChill.windEffect) {
    const at = Math.max(now, new Date(bitter.time).getTime())
    emit('wind-chill', bitter.apparentTemperature! <= RULES.windChill.severe ? 'warning' : 'notice',
      `Feels like ${format.temperature(bitter.apparentTemperature!)} ${dayPart(clock, at)}`,
      `The air is ${format.temperature(bitter.temperature)}; wind does the rest. Cover exposed skin.`)
  }
  if (sweltering && sweltering.apparentTemperature! >= RULES.heat.feelsLike) {
    const at = Math.max(now, new Date(sweltering.time).getTime())
    emit('heat', sweltering.apparentTemperature! >= RULES.heat.severe ? 'warning' : 'notice',
      `Feels like ${format.temperature(sweltering.apparentTemperature!)} ${dayPart(clock, at)}`,
      `Hottest around ${hourLabel(clock, at)}. Drink water and take breaks in the shade.`)
  }
}

// --- Rules: wind, sun, fog, air --------------------------------------------------------------

function conditionRules(context: Context): void {
  const { clock, hours, today, input, emit } = context
  const { format, now, timeZone } = clock
  const near = hours.slice(0, NEAR_HOURS).map(hour => hour.at)

  const gustiest = near.reduce<HourlyForecast | null>((top, step) =>
    step.windGust !== null && (!top || step.windGust > top.windGust!) ? step : top, null)
  if (gustiest && gustiest.windGust! >= RULES.gust.strong) {
    const at = Math.max(now, new Date(gustiest.time).getTime())
    emit('wind', gustiest.windGust! >= RULES.gust.severe ? 'warning' : 'notice',
      `Gusts to ${format.wind(gustiest.windGust!)} ${dayPart(clock, at)}`,
      `Strongest around ${hourLabel(clock, at)}. Secure anything loose outdoors.`)
  }

  // The stretch of today with very high UV.
  const strongSun = hours.map(hour => hour.at).filter((step) => {
    const time = new Date(step.time).getTime()
    return step.uvIndex !== null && roundTo(step.uvIndex) >= RULES.uv.veryHigh
      && time + HOUR > now && localDateKey(time, timeZone) === clock.today
  })
  if (strongSun.length) {
    const from = Math.max(now, new Date(strongSun[0]!.time).getTime())
    const to = new Date(strongSun[strongSun.length - 1]!.time).getTime()
    const peak = Math.max(...strongSun.map(step => roundTo(step.uvIndex!)))
    const level = peak >= RULES.uv.extreme ? 'Extreme' : 'Very high'
    const when = to - from < HOUR ? `around ${format.hour(to)}` : `from ${from === now ? 'now' : format.hour(from)} to ${format.hour(to)}`
    emit('uv', 'notice', `${level} UV ${when}`, `The UV index peaks at ${peak}. Sunscreen and a hat if you are outside.`)
  }

  // Dense fog now or on the way.
  const foggy = (step: HourlyForecast) => step.condition === 'fog' && (step.visibility === null || step.visibility <= RULES.fogVisibility)
  const firstFog = near.findIndex(foggy)
  if (firstFog !== -1) {
    let last = firstFog
    while (last + 1 < near.length && foggy(near[last + 1]!)) last++
    const bank = near.slice(firstFog, last + 1)
    const worst = bank.reduce<number | null>((low, step) => step.visibility === null ? low : low === null ? step.visibility : Math.min(low, step.visibility), null)
    const visibility = worst === null ? null : `Visibility down to ${format.distance(worst)}.`
    const clearsAt = new Date(near[last]!.time).getTime() + HOUR
    if (firstFog === 0) {
      const lasts = last + 1 < near.length
      emit('fog', 'warning', lasts ? `Dense fog until about ${hourLabel(clock, clearsAt)}` : 'Dense fog for most of the day',
        sentence(visibility, 'Allow extra travel time.'))
    }
    else if (bank.length >= 2) {
      const startsAt = new Date(near[firstFog]!.time).getTime()
      emit('fog', 'notice', `Dense fog likely ${dayPart(clock, startsAt)}`,
        sentence(`From around ${hourLabel(clock, startsAt)}.`, visibility, 'Allow extra travel time.'))
    }
  }

  // Air quality now, or getting worse later.
  const air = input.airQuality
  if (air) {
    const describe = (aqi: number) => usAqiCategory(aqi)!.label.toLowerCase()
    if (air.usAqi !== null && air.usAqi >= RULES.airQuality.sensitive) {
      const unhealthy = air.usAqi >= RULES.airQuality.unhealthy
      emit('air-quality', unhealthy ? 'warning' : 'notice', `Air quality is ${describe(air.usAqi)}`,
        `Modelled US AQI of ${Math.round(air.usAqi)}. ${unhealthy ? 'Limit time outdoors.' : 'Take it easy outdoors if you are sensitive to it.'}`)
    }
    else {
      const worst = air.hourly
        .filter((step) => {
          const time = new Date(step.time).getTime()
          return step.usAqi !== null && time > now && time <= now + NEAR_HOURS * HOUR
        })
        .reduce<typeof air.hourly[number] | null>((top, step) => !top || step.usAqi! > top.usAqi! ? step : top, null)
      if (worst && worst.usAqi! >= RULES.airQuality.sensitive) {
        const at = new Date(worst.time).getTime()
        emit('air-quality', 'notice', `Air quality worsens ${dayPart(clock, at)}`,
          `Modelled US AQI rises to about ${Math.round(worst.usAqi!)} around ${hourLabel(clock, at)}: ${describe(worst.usAqi!)}.`)
      }
    }
  }

  // Short winter days: say when the light goes, once it is close.
  if (today?.sunset && today.daylightDuration !== null && today.daylightDuration < RULES.earlySunset.daylight) {
    const sunset = new Date(today.sunset).getTime()
    if (sunset > now && sunset - now <= RULES.earlySunset.withinHours * HOUR) {
      emit('early-sunset', 'notice', `Sun sets at ${format.time(sunset)}`, `${formatDuration(today.daylightDuration)} of daylight today.`)
    }
  }
}

// --- Rules: good news and the days ahead ----------------------------------------------------

const FAIR: ConditionCode[] = ['clear', 'mostly-clear', 'partly-cloudy']

function isNiceDay(day: DailyForecast): boolean {
  const { low, high, rainChance, gust } = RULES.niceDay
  return day.temperatureMax !== null && day.temperatureMax >= low && day.temperatureMax <= high
    && (day.precipitationProbabilityMax ?? 0) < rainChance
    && (day.windGustMax ?? 0) < gust
    && FAIR.includes(day.condition)
}

/** `rain`, `snow` or `dry`, for a one-word summary of a day. */
function dayWeather(day: DailyForecast): 'rain' | 'snow' | 'dry' {
  if ((day.precipitationProbabilityMax ?? 0) < 50) return 'dry'
  if ((day.snowfallSum ?? 0) >= 1) return 'snow'
  return (day.precipitationSum ?? 0) >= 1 ? 'rain' : 'dry'
}

function outlookRules(context: Context, emitted: Set<HeadsUpKind>): void {
  const { clock, forecast, hours, today, input, emit } = context
  const { format, now, timeZone } = clock
  const daily = forecast.daily
  const index = today ? daily.indexOf(today) : -1
  if (!today || index === -1) return
  const nowHour = localHour(now, timeZone)
  const week = daily.slice(index, index + 7)

  // The pick of the week, while there is still day left to use.
  if (nowHour >= 6 && nowHour < 15 && isNiceDay(today)) {
    const others = week.slice(1).filter(isNiceDay).length
    if (others <= 2) {
      emit('nice-day', 'good', others === 0 ? 'Nicest day of the week' : 'One of the nicest days this week',
        `${conditionLabel(today.condition)} with a high of ${format.temperature(today.temperatureMax!)}.`)
    }
  }

  // A hot day followed by a cool, dry, calm night.
  if (nowHour >= 15 && (today.temperatureMax ?? -Infinity) >= RULES.openWindows.hotDay) {
    const night = hours.filter((hour) => {
      const local = localHour(hour.start, timeZone)
      return hour.start > now && (isTomorrow(clock, hour.start) ? local < 6 : local >= 20)
    })
    const lows = night.map(hour => hour.at.temperature).filter(value => value !== null)
    const { coolLow, coolHigh, dewPoint, gust } = RULES.openWindows
    const low = lows.length ? Math.min(...lows) : null
    if (night.length >= 6 && low !== null && low >= coolLow && low <= coolHigh
      && night.every(hour => !isWet(hour.over) && (hour.at.dewPoint ?? 0) <= dewPoint && (hour.at.windGust ?? 0) < gust)
      && (input.airQuality?.usAqi ?? 0) < RULES.airQuality.sensitive) {
      emit('open-windows', 'good', 'Good night for open windows', `Cooling to ${format.temperature(low)} with dry air and light wind.`)
    }
  }

  // The weekend, from Thursday on.
  const weekday = formatWeekday(now, timeZone)
  if (weekday === 'Thu' || weekday === 'Fri') {
    const saturday = week.find(day => formatWeekday(midday(day), timeZone) === 'Sat')
    const sunday = week.find(day => formatWeekday(midday(day), timeZone) === 'Sun')
    if (saturday && sunday) {
      const [first, second] = [dayWeather(saturday), dayWeather(sunday)]
      if (first !== 'dry' || second !== 'dry') {
        const summary = first === second ? `${first} both days` : `${first} Saturday, ${second} Sunday`
        const highs = saturday.temperatureMax !== null && sunday.temperatureMax !== null
          ? `Highs of ${format.temperature(saturday.temperatureMax)} Saturday and ${format.temperature(sunday.temperatureMax)} Sunday.`
          : null
        emit('weekend', 'notice', `Weekend: ${summary}`, highs)
      }
    }
  }

  // A big swing later in the week (tomorrow has its own line).
  for (let i = 2; i < week.length; i++) {
    const day = week[i]!
    const before = week[i - 1]!
    if (day.temperatureMax === null || before.temperatureMax === null) continue
    if (Math.abs(day.temperatureMax - before.temperatureMax) < RULES.bigChange) continue
    const colder = day.temperatureMax < before.temperatureMax
    emit('big-change', 'notice', `Big ${colder ? 'cooldown' : 'warm-up'} ${formatWeekday(midday(day), timeZone, 'long')}`,
      `High of ${format.temperature(day.temperatureMax)}, ${colder ? 'down' : 'up'} from ${format.temperature(before.temperatureMax)} on ${formatWeekday(midday(before), timeZone, 'long')}.`)
    break
  }

  // Snow on the way that the hour-by-hour rules have not already announced.
  const snowy = week.slice(1, 6).find(day => (day.snowfallSum ?? 0) >= RULES.snowAhead)
  if (snowy && !(emitted.has('snow') && snowy === week[1])) {
    const when = snowy === week[1] ? 'tomorrow' : `on ${formatWeekday(midday(snowy), timeZone, 'long')}`
    emit('snow-ahead', 'notice', `Snow ${when}`, `About ${format.snowfall(snowy.snowfallSum!)} expected.`)
  }
}

// --- Rules: the sky -------------------------------------------------------------------------

/** Mean cloud cover (percent) over a span, from the hourly forecast; null when it is not covered. */
function cloudCover(forecast: Forecast, start: number, end: number): number | null {
  const values = forecast.hourly
    .filter((step) => {
      const time = new Date(step.time).getTime()
      return step.cloudCover !== null && time + HOUR > start && time <= end
    })
    .map(step => step.cloudCover!)
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
}

function skyRules(context: Context): void {
  const { clock, forecast, input, emit } = context
  const { format, now } = clock
  const percent = (fraction: number) => `${Math.round(fraction * 100)}%`

  for (const event of input.sky) {
    const time = new Date(event.time).getTime()
    const start = new Date(event.start).getTime()
    const end = new Date(event.end).getTime()
    if (end <= now) continue

    // Judge the sky over the part that is still to come, at most the first three hours of it.
    const from = Math.max(now, start)
    const clouds = cloudCover(forecast, from, Math.min(end, from + 3 * HOUR))
    const overcast = clouds !== null && clouds > RULES.cloudy
    const skyNote = clouds === null ? null : clouds <= 30 ? 'Skies should be clear.' : overcast ? 'Cloud may hide it.' : 'Some cloud is expected.'
    const night = nightLabel(clock, Math.max(now, time))

    switch (event.kind) {
      case 'lunar-eclipse': {
        // Rare enough to mention even under cloud, with the caveat.
        if (!night) break
        const total = event.type === 'total' && event.totalStart && event.totalEnd
        emit('lunar-eclipse', 'sky', `${total ? 'Total' : 'Partial'} lunar eclipse ${night}`, sentence(
          total
            ? `The moon turns red from ${format.time(event.totalStart!)} to ${format.time(event.totalEnd!)}.`
            : `Earth's shadow covers up to ${percent(event.obscuration)} of the moon, deepest at ${format.time(time)}.`,
          skyNote
        ))
        break
      }
      case 'solar-eclipse': {
        if (start - now > 24 * HOUR) break
        const span = `from ${format.time(start)} to ${format.time(end)}`
        emit('solar-eclipse', 'sky', `${event.type === 'total' ? 'Total' : event.type === 'annular' ? 'Annular' : 'Partial'} solar eclipse at ${timeLabel(clock, time)}`, sentence(
          event.type === 'total'
            ? `The moon covers the sun completely; the partial phases run ${span}.`
            : event.obscuration !== null
              ? `The moon covers ${percent(event.obscuration)} of the sun, ${span}.`
              : `Visible ${span}.`,
          'Never look at the sun without eclipse glasses.',
          skyNote
        ))
        break
      }
      case 'full-moon': {
        if (overcast || night !== 'tonight') break
        emit('full-moon', 'sky', `${event.supermoon ? 'Supermoon' : 'Full moon'} tonight`, sentence(
          time > now ? `Rises at ${format.time(time)}.` : `Up until ${timeLabel(clock, end)}.`,
          event.supermoon && 'It is near its closest to Earth, so slightly bigger and brighter than usual.',
          skyNote
        ))
        break
      }
      case 'meteor-shower': {
        if (overcast || !night) break
        emit('meteor-shower', 'sky', `${event.name} meteor shower peaks ${night}`, sentence(
          `Best around ${format.hour(time)}: up to ${event.zenithalHourlyRate} meteors an hour under a dark sky.`,
          event.moonlight >= 0.5 && 'A bright moon will hide the fainter ones.',
          skyNote
        ))
        break
      }
      case 'conjunction': {
        if (overcast || start - now > 20 * HOUR) break
        const [first, second] = event.bodies
        const when = event.when === 'evening' ? (night ?? 'tonight') : `before sunrise${isTomorrow(clock, time) ? ' tomorrow' : ''}`
        const title = first === 'Moon' ? `The moon passes close to ${second} ${when}` : `${first} and ${second} close together ${when}`
        emit('conjunction', 'sky', title, sentence(
          `Look ${DIRECTION_WORDS[event.direction]} around ${format.time(time)}; they are ${event.separation}° apart.`,
          skyNote
        ))
        break
      }
      case 'aurora': {
        if (overcast || !night) break
        const lights = event.hemisphere === 'north' ? 'Northern' : 'Southern'
        emit('aurora', 'sky', `${lights} lights possible ${night}`, sentence(
          `Geomagnetic activity is forecast to reach Kp ${Math.round(event.kp)} between ${format.hour(from)} and ${format.hour(end)}.`,
          `Look ${event.hemisphere}, away from city lights.`,
          skyNote
        ))
        break
      }
      case 'space-station': {
        if (overcast || start <= now || start - now > 20 * HOUR) break
        const minutes = Math.max(1, Math.round((end - start) / MINUTE))
        emit('space-station', 'sky', `Space station passes over at ${timeLabel(clock, start)}`, sentence(
          `A bright, steady light crossing from the ${DIRECTION_WORDS[event.from]} to the ${DIRECTION_WORDS[event.to]} for about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'},`,
          `up to ${event.maxElevation}° above the horizon.`
        ))
        break
      }
    }
  }
}

// --- Official alerts ------------------------------------------------------------------------

/** Alert wording → the heads-ups that would only repeat it. First match per alert wins. */
const ALERT_COVERAGE: readonly [RegExp, HeadsUpKind[]][] = [
  [/wind chill|extreme cold|cold weather|freeze|frost/i, ['wind-chill', 'freeze']],
  [/winter storm|blizzard|snow|winter weather|ice storm|freezing rain/i, ['snow', 'ice', 'snow-ahead']],
  [/thunderstorm|tornado/i, ['storms']],
  [/heat/i, ['heat']],
  [/wind|gale/i, ['wind']],
  [/fog/i, ['fog']],
  [/air quality/i, ['air-quality']]
]

/** Kinds already covered by an active official alert, which says it with more authority. */
export function kindsCoveredByAlerts(alerts: WeatherAlert[]): Set<HeadsUpKind> {
  const covered = new Set<HeadsUpKind>()
  for (const alert of alerts) {
    const match = ALERT_COVERAGE.find(([pattern]) => pattern.test(alert.event))
    for (const kind of match?.[1] ?? []) covered.add(kind)
  }
  return covered
}

// --- Entry point ----------------------------------------------------------------------------

/**
 * Everything worth a heads-up right now, most important first. The caller decides how many to
 * show.
 */
export function buildHeadsUps(input: HeadsUpInput, format: HeadsUpFormat): HeadsUp[] {
  const now = new Date(input.now).getTime()
  const { forecast } = input
  const timeZone = format.timeZone
  const clock: Clock = {
    now,
    timeZone,
    today: localDateKey(now, timeZone),
    tomorrow: localDateKey(now + 24 * HOUR, timeZone),
    format
  }

  const covered = kindsCoveredByAlerts(input.alerts)
  const found = new Map<HeadsUpKind, HeadsUp>()
  const emit: Emit = (kind, tone, title, detail = null) => {
    if (covered.has(kind) || found.has(kind)) return
    found.set(kind, { kind, tone, priority: PRIORITY[kind], title, detail })
  }

  const context: Context = {
    input,
    clock,
    forecast,
    current: input.current ?? forecast.current,
    hours: upcomingIntervals(forecast.hourly, now, LOOKAHEAD_HOURS),
    today: forecast.daily.find(day => day.date === clock.today) ?? null,
    emit
  }

  precipitationRules(context)
  temperatureRules(context)
  conditionRules(context)
  outlookRules(context, new Set(found.keys()))
  skyRules(context)

  return [...found.values()].sort((a, b) => b.priority - a.priority)
}
