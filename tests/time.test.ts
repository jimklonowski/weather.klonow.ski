import { describe, expect, it } from 'vitest'
import {
  formatDateTime,
  formatHour,
  formatLongDate,
  formatMonthDay,
  formatRelativeTime,
  formatTime,
  formatTimeFromNow,
  formatWeekday,
  isValidTimeZone,
  localDateKey,
  localHour,
  localMinute,
  minutesSince,
  relativeDayLabel,
  timeZoneAbbreviation,
  unixToIso
} from '../shared/utils/time'

const CHICAGO = 'America/Chicago'
const TOKYO = 'Asia/Tokyo'

describe('formatting in the location time zone', () => {
  // 2:51 PM CST on Monday 14 December 2026.
  const instant = '2026-12-14T20:51:00Z'

  it('formats the time of day in 12 and 24 hour clocks', () => {
    expect(formatTime(instant, CHICAGO)).toBe('2:51 PM')
    expect(formatTime(instant, CHICAGO, '24h')).toBe('14:51')
    expect(formatTime(instant, TOKYO)).toBe('5:51 AM')
  })

  it('uses a plain space before AM/PM whatever the ICU version', () => {
    expect(formatTime(instant, CHICAGO)).not.toMatch(/[\u202F\u00A0]/)
    expect(formatDateTime(instant, CHICAGO)).not.toMatch(/[\u202F\u00A0]/)
  })

  it('formats hours for hourly columns', () => {
    expect(formatHour('2026-12-14T21:00:00Z', CHICAGO)).toBe('3 PM')
    expect(formatHour('2026-12-14T21:00:00Z', CHICAGO, '24h')).toBe('15:00')
    expect(formatHour('2026-12-14T06:00:00Z', CHICAGO)).toBe('12 AM')
    expect(formatHour('2026-12-14T06:00:00Z', CHICAGO, '24h')).toBe('00:00')
  })

  it('formats dates', () => {
    expect(formatWeekday(instant, CHICAGO)).toBe('Mon')
    expect(formatWeekday(instant, CHICAGO, 'long')).toBe('Monday')
    expect(formatMonthDay(instant, CHICAGO)).toBe('Dec 14')
    expect(formatLongDate(instant, CHICAGO)).toBe('Monday, December 14')
  })

  it('formats a full date and time with the zone', () => {
    expect(formatDateTime(instant, CHICAGO)).toBe('Mon, Dec 14, 2:51 PM CST')
    expect(formatDateTime(instant, CHICAGO, '24h')).toBe('Mon, Dec 14, 14:51 CST')
  })

  it('handles zones with a half-hour offset', () => {
    expect(formatTime(instant, 'Asia/Kolkata')).toBe('2:21 AM')
    expect(localDateKey(instant, 'Asia/Kolkata')).toBe('2026-12-15')
  })

  it('accepts ISO strings, epoch milliseconds and Date objects alike', () => {
    const ms = Date.parse(instant)
    expect(formatTime(ms, CHICAGO)).toBe('2:51 PM')
    expect(formatTime(new Date(ms), CHICAGO)).toBe('2:51 PM')
  })
})

describe('localDateKey and localHour', () => {
  it('gives the calendar date where the location is, not in UTC', () => {
    const instant = '2026-12-15T02:30:00Z'
    expect(localDateKey(instant, CHICAGO)).toBe('2026-12-14')
    expect(localDateKey(instant, TOKYO)).toBe('2026-12-15')
    expect(localDateKey(instant, 'UTC')).toBe('2026-12-15')
  })

  it('gives the local hour, with midnight as 0', () => {
    expect(localHour('2026-12-14T06:00:00Z', CHICAGO)).toBe(0)
    expect(localHour('2026-12-14T20:51:00Z', CHICAGO)).toBe(14)
    expect(localHour('2026-12-14T20:51:00Z', TOKYO)).toBe(5)
  })

  it('gives the local minute, which a half-hour offset shifts', () => {
    expect(localMinute('2026-12-14T20:00:00Z', CHICAGO)).toBe(0)
    expect(localMinute('2026-12-14T20:45:00Z', CHICAGO)).toBe(45)
    // Newfoundland is three and a half hours behind UTC.
    expect(localMinute('2026-12-14T20:00:00Z', 'America/St_Johns')).toBe(30)
  })
})

describe('daylight saving time', () => {
  it('skips 2 AM when clocks go forward', () => {
    // US clocks went forward on 8 March 2026 at 08:00 UTC.
    expect(formatTime('2026-03-08T07:59:00Z', CHICAGO)).toBe('1:59 AM')
    expect(formatTime('2026-03-08T08:00:00Z', CHICAGO)).toBe('3:00 AM')
    expect(localHour('2026-03-08T07:59:00Z', CHICAGO)).toBe(1)
    expect(localHour('2026-03-08T08:00:00Z', CHICAGO)).toBe(3)
  })

  it('repeats 1 AM when clocks go back', () => {
    // ...and back on 1 November 2026 at 07:00 UTC.
    expect(formatTime('2026-11-01T06:30:00Z', CHICAGO)).toBe('1:30 AM')
    expect(formatTime('2026-11-01T07:30:00Z', CHICAGO)).toBe('1:30 AM')
    expect(timeZoneAbbreviation('2026-11-01T06:30:00Z', CHICAGO)).toBe('CDT')
    expect(timeZoneAbbreviation('2026-11-01T07:30:00Z', CHICAGO)).toBe('CST')
  })

  it('names the zone for the instant, not for today', () => {
    expect(timeZoneAbbreviation('2026-12-14T20:51:00Z', CHICAGO)).toBe('CST')
    expect(timeZoneAbbreviation('2026-07-14T20:51:00Z', CHICAGO)).toBe('CDT')
    expect(timeZoneAbbreviation('2026-12-14T20:51:00Z', 'UTC')).toBe('UTC')
  })
})

describe('relativeDayLabel', () => {
  const now = '2026-12-14T20:00:00Z'

  it('labels today, tomorrow and later days', () => {
    expect(relativeDayLabel('2026-12-14T23:00:00Z', CHICAGO, now)).toBe('Today')
    expect(relativeDayLabel('2026-12-15T18:00:00Z', CHICAGO, now)).toBe('Tue')
    expect(relativeDayLabel('2026-12-15T18:00:00Z', CHICAGO, now, 'long')).toBe('Tomorrow')
    expect(relativeDayLabel('2026-12-17T18:00:00Z', CHICAGO, now)).toBe('Thu')
    expect(relativeDayLabel('2026-12-17T18:00:00Z', CHICAGO, now, 'long')).toBe('Thursday')
  })

  it('judges "today" in the location time zone', () => {
    // 9 PM on the 14th in Chicago is already noon on the 15th in Tokyo.
    const evening = '2026-12-15T03:00:00Z'
    const later = '2026-12-15T07:00:00Z'
    expect(relativeDayLabel(later, CHICAGO, evening, 'long')).toBe('Tomorrow')
    expect(relativeDayLabel(later, TOKYO, evening, 'long')).toBe('Today')
  })
})

describe('relative time', () => {
  const now = '2026-12-14T20:00:00Z'

  it('describes how long ago something happened', () => {
    expect(formatRelativeTime('2026-12-14T19:59:30Z', now)).toBe('just now')
    expect(formatRelativeTime('2026-12-14T19:51:00Z', now)).toBe('9 min ago')
    expect(formatRelativeTime('2026-12-14T18:00:00Z', now)).toBe('2 h ago')
    expect(formatRelativeTime('2026-12-11T20:00:00Z', now)).toBe('3 d ago')
  })

  it('reads a slightly future instant as "just now"', () => {
    expect(formatRelativeTime('2026-12-14T20:02:00Z', now)).toBe('just now')
  })

  it('describes a time either side of now, for forecasts', () => {
    expect(formatTimeFromNow('2026-12-14T20:45:00Z', now)).toBe('in 45 min')
    expect(formatTimeFromNow('2026-12-14T22:30:00Z', now)).toBe('in 2 h 30 min')
    expect(formatTimeFromNow('2026-12-15T02:00:00Z', now)).toBe('in 6 h')
    expect(formatTimeFromNow('2026-12-14T19:40:00Z', now)).toBe('20 min ago')
    expect(formatTimeFromNow('2026-12-14T20:03:00Z', now)).toBe('now')
    expect(formatTimeFromNow('2026-12-14T19:57:00Z', now)).toBe('now')
  })

  it('counts minutes between instants', () => {
    expect(minutesSince('2026-12-14T19:30:00Z', now)).toBe(30)
    expect(minutesSince('2026-12-14T20:10:00Z', now)).toBe(-10)
  })
})

describe('helpers', () => {
  it('recognises valid IANA zones', () => {
    expect(isValidTimeZone(CHICAGO)).toBe(true)
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false)
    expect(isValidTimeZone('')).toBe(false)
    expect(isValidTimeZone(null)).toBe(false)
  })

  it('converts epoch seconds to ISO-8601 UTC', () => {
    expect(unixToIso(0)).toBe('1970-01-01T00:00:00.000Z')
    expect(unixToIso(1797281460)).toBe(new Date(1797281460000).toISOString())
    expect(unixToIso(null)).toBeNull()
    expect(unixToIso(Number.NaN)).toBeNull()
  })
})
