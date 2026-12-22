/**
 * Time handling. Timestamps travel as ISO-8601 UTC strings and are formatted in the *location's*
 * IANA time zone, never the viewer's or the server's. The locale is fixed so server and client
 * render identical text.
 */

import type { ClockFormat } from './units'

const LOCALE = 'en-US'

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function formatter(timeZone: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${timeZone}|${JSON.stringify(options)}`
  let cached = formatterCache.get(key)
  if (!cached) {
    cached = new Intl.DateTimeFormat(LOCALE, { ...options, timeZone })
    formatterCache.set(key, cached)
  }
  return cached
}

type DateInput = string | number | Date

function toDate(value: DateInput): Date {
  return value instanceof Date ? value : new Date(value)
}

/**
 * Newer ICU data separates the time from AM/PM with a narrow no-break space, older data with a
 * plain one. Server and browser can disagree, so the output is normalized to a plain space.
 */
function plain(text: string): string {
  return text.replace(/[\u202F\u00A0]/g, ' ')
}

export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false
  try {
    new Intl.DateTimeFormat(LOCALE, { timeZone })
    return true
  }
  catch {
    return false
  }
}

/** Seconds since the Unix epoch → ISO-8601 UTC, or null for a missing value. */
export function unixToIso(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return null
  return new Date(seconds * 1000).toISOString()
}

/** `2:51 PM` or `14:51` */
export function formatTime(value: DateInput, timeZone: string, clock: ClockFormat = '12h'): string {
  return plain(formatter(timeZone, clock === '24h'
    ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
    : { hour: 'numeric', minute: '2-digit', hourCycle: 'h12' }).format(toDate(value)))
}

/** `3 PM` or `15:00` — for hourly columns. */
export function formatHour(value: DateInput, timeZone: string, clock: ClockFormat = '12h'): string {
  return plain(clock === '24h'
    ? formatter(timeZone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(toDate(value))
    : formatter(timeZone, { hour: 'numeric', hourCycle: 'h12' }).format(toDate(value)))
}

/** `Mon` / `Monday` */
export function formatWeekday(value: DateInput, timeZone: string, style: 'short' | 'long' = 'short'): string {
  return formatter(timeZone, { weekday: style }).format(toDate(value))
}

/** `Dec 14` */
export function formatMonthDay(value: DateInput, timeZone: string): string {
  return formatter(timeZone, { month: 'short', day: 'numeric' }).format(toDate(value))
}

/** `Monday, December 14` */
export function formatLongDate(value: DateInput, timeZone: string): string {
  return formatter(timeZone, { weekday: 'long', month: 'long', day: 'numeric' }).format(toDate(value))
}

/** `Mon, Dec 14, 2:51 PM CST` — for alert times, which may be days away. */
export function formatDateTime(value: DateInput, timeZone: string, clock: ClockFormat = '12h'): string {
  return plain(formatter(timeZone, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: clock === '24h' ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: clock === '24h' ? 'h23' : 'h12',
    timeZoneName: 'short'
  }).format(toDate(value)))
}

/** Short zone name at that instant, e.g. `CST`, `CDT`, `GMT+1`. */
export function timeZoneAbbreviation(value: DateInput, timeZone: string): string {
  const part = formatter(timeZone, { timeZoneName: 'short' })
    .formatToParts(toDate(value))
    .find(p => p.type === 'timeZoneName')
  return part?.value ?? ''
}

/** Calendar date in the given zone as `YYYY-MM-DD`. */
export function localDateKey(value: DateInput, timeZone: string): string {
  const parts = formatter(timeZone, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(toDate(value))
  const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Hour of day (0–23) in the given zone. */
export function localHour(value: DateInput, timeZone: string): number {
  const text = formatter(timeZone, { hour: '2-digit', hourCycle: 'h23' }).format(toDate(value))
  return Number.parseInt(text, 10)
}

/** Minute of the hour (0–59) in the given zone: not UTC's where the offset ends in a half hour. */
export function localMinute(value: DateInput, timeZone: string): number {
  const part = formatter(timeZone, { minute: 'numeric' }).formatToParts(toDate(value)).find(p => p.type === 'minute')
  return Number.parseInt(part?.value ?? '0', 10)
}

/**
 * "Today", "Tomorrow", or the weekday, judged in the location's time zone.
 */
export function relativeDayLabel(value: DateInput, timeZone: string, now: DateInput, style: 'short' | 'long' = 'short'): string {
  const key = localDateKey(value, timeZone)
  if (key === localDateKey(now, timeZone)) return 'Today'
  const tomorrow = new Date(toDate(now).getTime() + 24 * 3600 * 1000)
  if (key === localDateKey(tomorrow, timeZone)) return style === 'long' ? 'Tomorrow' : formatWeekday(value, timeZone)
  return formatWeekday(value, timeZone, style)
}

/** `just now`, `9 min ago`, `2 h ago`, `3 d ago`. Future instants read as `just now`. */
export function formatRelativeTime(value: DateInput, now: DateInput): string {
  const seconds = Math.round((toDate(now).getTime() - toDate(value).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.floor(hours / 24)} d ago`
}

/**
 * How far an instant is from now, either way: `in 45 min`, `in 2 h 30 min`, `20 min ago`, or
 * `now` within five minutes. For times a forecast shows, which may sit just behind the clock.
 */
export function formatTimeFromNow(value: DateInput, now: DateInput): string {
  const minutes = Math.round((toDate(value).getTime() - toDate(now).getTime()) / 60000)
  const span = Math.abs(minutes)
  if (span < 5) return 'now'
  const hours = Math.floor(span / 60)
  const rest = span % 60
  const text = hours === 0 ? `${rest} min` : rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
  return minutes > 0 ? `in ${text}` : `${text} ago`
}

/** Minutes elapsed between two instants (negative if `value` is after `now`). */
export function minutesSince(value: DateInput, now: DateInput): number {
  return (toDate(now).getTime() - toDate(value).getTime()) / 60000
}
