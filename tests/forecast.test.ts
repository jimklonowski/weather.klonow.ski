import { describe, expect, it } from 'vitest'
import {
  currentHour,
  findToday,
  groupHoursByDay,
  isUsableObservation,
  pressureTrend,
  resolveCurrent,
  sumHourly,
  temperatureExtent,
  temperatureRangeBar,
  upcomingDays,
  upcomingHours,
  withSunEvents
} from '../shared/utils/forecast'
import { dailyStep, hourlySeries, modelConditions, stationObservation } from './fixtures/builders'

const CHICAGO = 'America/Chicago'
const TOKYO = 'Asia/Tokyo'

describe('upcomingHours and currentHour', () => {
  const hourly = hourlySeries('2026-12-14T00:00:00Z', 48)

  it('starts with the hour that contains now', () => {
    const next = upcomingHours(hourly, '2026-12-14T05:30:00Z', 3)
    expect(next.map(hour => hour.time)).toEqual([
      '2026-12-14T05:00:00.000Z',
      '2026-12-14T06:00:00.000Z',
      '2026-12-14T07:00:00.000Z'
    ])
  })

  it('moves on exactly at the top of the hour', () => {
    expect(upcomingHours(hourly, '2026-12-14T06:00:00Z', 1)[0]?.time).toBe('2026-12-14T06:00:00.000Z')
  })

  it('returns what is left near the end of the series, and nothing after it', () => {
    expect(upcomingHours(hourly, '2026-12-15T22:10:00Z', 24)).toHaveLength(2)
    expect(upcomingHours(hourly, '2026-12-16T00:00:00Z', 24)).toEqual([])
  })

  it('finds the step for the current hour only when the series covers it', () => {
    expect(currentHour(hourly, '2026-12-14T05:30:00Z')?.time).toBe('2026-12-14T05:00:00.000Z')
    expect(currentHour(hourly, '2026-12-13T23:59:00Z')).toBeNull()
    expect(currentHour(hourly, '2026-12-16T00:00:00Z')).toBeNull()
  })
})

describe('groupHoursByDay', () => {
  it('splits at local midnight, not UTC midnight', () => {
    const groups = groupHoursByDay(hourlySeries('2026-12-14T00:00:00Z', 48), CHICAGO)
    expect(groups.map(group => [group.date, group.hours.length])).toEqual([
      ['2026-12-13', 6],
      ['2026-12-14', 24],
      ['2026-12-15', 18]
    ])
    expect(groups[1]?.hours[0]?.time).toBe('2026-12-14T06:00:00.000Z')
  })

  it('gives a 23-hour day when clocks go forward', () => {
    const groups = groupHoursByDay(hourlySeries('2026-03-08T00:00:00Z', 48), CHICAGO)
    expect(groups.find(group => group.date === '2026-03-08')?.hours).toHaveLength(23)
  })

  it('gives a 25-hour day when clocks go back', () => {
    const groups = groupHoursByDay(hourlySeries('2026-11-01T00:00:00Z', 48), CHICAGO)
    expect(groups.find(group => group.date === '2026-11-01')?.hours).toHaveLength(25)
  })

  it('returns no groups for an empty series', () => {
    expect(groupHoursByDay([], CHICAGO)).toEqual([])
  })
})

describe('withSunEvents', () => {
  // Chicago's local day: midnight CST is 06:00Z. Sunrise 7:10 AM, sunset 4:20 PM.
  const day = dailyStep('2026-12-14')
  const kinds = (rows: ReturnType<typeof withSunEvents>) => rows.map(row => row.kind === 'hour' ? row.time.slice(11, 16) : row.kind)

  it('puts each event after the hour that contains it', () => {
    const rows = withSunEvents(hourlySeries('2026-12-14T12:00:00Z', 12), [day])
    expect(kinds(rows)).toEqual([
      '12:00', '13:00', 'sunrise', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '21:00', '22:00', 'sunset', '23:00'
    ])
    expect(rows[2]).toEqual({ kind: 'sunrise', time: '2026-12-14T13:10:00.000Z' })
  })

  it('keeps an event on the hour with the hour it starts', () => {
    const onTheHour = dailyStep('2026-12-14', { sunrise: '2026-12-14T13:00:00.000Z', sunset: null })
    expect(kinds(withSunEvents(hourlySeries('2026-12-14T12:00:00Z', 3), [onTheHour]))).toEqual(['12:00', '13:00', 'sunrise', '14:00'])
  })

  it('leaves out events before the first hour or after the last', () => {
    // 14:00Z–21:59Z: sunrise has passed, sunset is still to come but beyond the span.
    const rows = withSunEvents(hourlySeries('2026-12-14T14:00:00Z', 8), [day])
    expect(rows.every(row => row.kind === 'hour')).toBe(true)
    expect(rows).toHaveLength(8)
  })

  it('shows an event in the final hour after the last step', () => {
    expect(kinds(withSunEvents(hourlySeries('2026-12-14T21:00:00Z', 2), [day]))).toEqual(['21:00', '22:00', 'sunset'])
  })

  it('finds the events whichever daily entry carries them', () => {
    const days = [dailyStep('2026-12-13'), day, dailyStep('2026-12-15')]
    const rows = withSunEvents(hourlySeries('2026-12-14T06:00:00Z', 24), days)
    expect(rows.filter(row => row.kind !== 'hour')).toEqual([
      { kind: 'sunrise', time: '2026-12-14T13:10:00.000Z' },
      { kind: 'sunset', time: '2026-12-14T22:20:00.000Z' }
    ])
  })

  it('skips a sunrise or sunset the provider could not compute', () => {
    const polarNight = dailyStep('2026-12-14', { sunrise: null, sunset: null })
    expect(withSunEvents(hourlySeries('2026-12-14T06:00:00Z', 24), [polarNight])).toHaveLength(24)
  })

  it('returns no rows for an empty series', () => {
    expect(withSunEvents([], [day])).toEqual([])
  })
})

describe('findToday and upcomingDays', () => {
  const daily = [dailyStep('2026-12-13'), dailyStep('2026-12-14'), dailyStep('2026-12-15'), dailyStep('2026-12-16')]
  // 9 PM on the 14th in Chicago; noon on the 15th in Tokyo.
  const now = '2026-12-15T03:00:00Z'

  it('picks the day that is today where the location is', () => {
    expect(findToday(daily, now, CHICAGO)?.date).toBe('2026-12-14')
    expect(findToday(daily, now, TOKYO)?.date).toBe('2026-12-15')
  })

  it('returns null when today is not in the forecast', () => {
    expect(findToday(daily, '2026-12-20T12:00:00Z', CHICAGO)).toBeNull()
  })

  it('drops days that have passed and honours the count', () => {
    expect(upcomingDays(daily, now, CHICAGO).map(day => day.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16'])
    expect(upcomingDays(daily, now, TOKYO).map(day => day.date)).toEqual(['2026-12-15', '2026-12-16'])
    expect(upcomingDays(daily, now, CHICAGO, 2)).toHaveLength(2)
  })
})

describe('temperature range', () => {
  it('finds the extent across days, ignoring missing values', () => {
    const days = [
      dailyStep('2026-12-14', { temperatureMin: -4, temperatureMax: 3 }),
      dailyStep('2026-12-15', { temperatureMin: null, temperatureMax: 9 }),
      dailyStep('2026-12-16', { temperatureMin: -7, temperatureMax: null })
    ]
    expect(temperatureExtent(days)).toEqual({ min: -7, max: 9 })
  })

  it('has no extent without temperatures', () => {
    expect(temperatureExtent([])).toBeNull()
    expect(temperatureExtent([dailyStep('2026-12-14', { temperatureMin: null, temperatureMax: null })])).toBeNull()
  })

  it('positions a day within the extent as percentages', () => {
    const extent = { min: 0, max: 20 }
    expect(temperatureRangeBar({ temperatureMin: 5, temperatureMax: 15 }, extent)).toEqual({ offset: 25, width: 50 })
    expect(temperatureRangeBar({ temperatureMin: 0, temperatureMax: 20 }, extent)).toEqual({ offset: 0, width: 100 })
  })

  it('fills the bar when every day has the same temperature', () => {
    expect(temperatureRangeBar({ temperatureMin: 5, temperatureMax: 5 }, { min: 5, max: 5 })).toEqual({ offset: 0, width: 100 })
  })

  it('has no bar when a value is missing', () => {
    expect(temperatureRangeBar({ temperatureMin: null, temperatureMax: 15 }, { min: 0, max: 20 })).toBeNull()
    expect(temperatureRangeBar({ temperatureMin: 5, temperatureMax: 15 }, null)).toBeNull()
  })
})

describe('sumHourly', () => {
  it('adds up what is known', () => {
    const hours = hourlySeries('2026-12-14T00:00:00Z', 3, index => ({ precipitation: [1, null, 2.5][index] }))
    expect(sumHourly(hours, 'precipitation')).toBe(3.5)
  })

  it('is null, not zero, when nothing is known', () => {
    const hours = hourlySeries('2026-12-14T00:00:00Z', 3, () => ({ snowfall: null }))
    expect(sumHourly(hours, 'snowfall')).toBeNull()
    expect(sumHourly([], 'snowfall')).toBeNull()
  })
})

describe('pressureTrend', () => {
  const series = (pressures: (number | null)[]) =>
    hourlySeries('2026-12-14T00:00:00Z', pressures.length, index => ({ pressure: pressures[index] }))

  it('compares the current hour with three hours earlier', () => {
    const now = '2026-12-14T04:20:00Z'
    expect(pressureTrend(series([1010, 1010, 1011, 1012, 1013, 1014]), now)).toBe('rising')
    expect(pressureTrend(series([1015, 1014, 1013, 1012, 1011, 1010]), now)).toBe('falling')
    expect(pressureTrend(series([1012, 1012.2, 1012.4, 1012.5, 1012.6, 1012.9]), now)).toBe('steady')
  })

  it('looks ahead when the series starts at the current hour', () => {
    expect(pressureTrend(series([1010, 1011, 1012, 1013]), '2026-12-14T00:10:00Z')).toBe('rising')
  })

  it('is null when the values are missing or the series has ended', () => {
    expect(pressureTrend(series([1010, null, 1011, 1012, null]), '2026-12-14T04:20:00Z')).toBeNull()
    expect(pressureTrend(series([1010, 1011]), '2026-12-15T00:00:00Z')).toBeNull()
  })
})

describe('isUsableObservation', () => {
  const now = '2026-12-14T20:00:00Z'

  it('accepts a recent report with a temperature', () => {
    expect(isUsableObservation(stationObservation({ time: '2026-12-14T19:30:00Z' }), now)).toBe(true)
    expect(isUsableObservation(stationObservation({ time: '2026-12-14T18:00:00Z' }), now)).toBe(true)
  })

  it('rejects a report more than two hours old', () => {
    expect(isUsableObservation(stationObservation({ time: '2026-12-14T17:59:00Z' }), now)).toBe(false)
  })

  it('rejects a report without a temperature', () => {
    expect(isUsableObservation(stationObservation({ temperature: null }), now)).toBe(false)
  })

  it('tolerates a slightly fast station clock but not a wrong one', () => {
    expect(isUsableObservation(stationObservation({ time: '2026-12-14T20:10:00Z' }), now)).toBe(true)
    expect(isUsableObservation(stationObservation({ time: '2026-12-14T20:20:00Z' }), now)).toBe(false)
  })

  it('rejects a missing report', () => {
    expect(isUsableObservation(null, now)).toBe(false)
    expect(isUsableObservation(undefined, now)).toBe(false)
  })
})

describe('resolveCurrent', () => {
  const now = '2026-12-14T20:00:00Z'

  it('prefers a recent station report and marks it as observed', () => {
    const resolved = resolveCurrent(modelConditions(), stationObservation(), now)
    expect(resolved.conditions.kind).toBe('observation')
    expect(resolved.conditions.temperature).toBe(1.1)
    expect(resolved.conditions.condition).toBe('snow')
    expect(resolved.observation?.station.id).toBe('KMDW')
  })

  it('fills what the station did not report from the model, and says which fields', () => {
    const resolved = resolveCurrent(modelConditions(), stationObservation(), now)
    expect(resolved.estimated.sort()).toEqual(['cloudCover', 'precipitation', 'uvIndex', 'windGust'])
    expect(resolved.conditions.uvIndex).toBe(1.2)
    expect(resolved.conditions.windGust).toBe(30)
  })

  it('does not list a field as estimated when the model lacks it too', () => {
    const resolved = resolveCurrent(modelConditions({ uvIndex: null }), stationObservation(), now)
    expect(resolved.estimated).not.toContain('uvIndex')
    expect(resolved.conditions.uvIndex).toBeNull()
  })

  it('borrows the sky condition and day flag when the station has none', () => {
    const resolved = resolveCurrent(
      modelConditions({ condition: 'partly-cloudy', isDay: false }),
      stationObservation({ condition: 'unknown', isDay: null }),
      now
    )
    expect(resolved.conditions.condition).toBe('partly-cloudy')
    expect(resolved.conditions.isDay).toBe(false)
  })

  it('falls back to the model, unmarked, when the report is stale or missing', () => {
    const model = modelConditions()
    const stale = resolveCurrent(model, stationObservation({ time: '2026-12-14T15:00:00Z' }), now)
    expect(stale).toEqual({ conditions: model, observation: null, estimated: [] })
    expect(resolveCurrent(model, null, now).conditions.kind).toBe('model')
  })

  it('leaves its inputs untouched', () => {
    const observation = stationObservation()
    resolveCurrent(modelConditions(), observation, now)
    expect(observation.uvIndex).toBeNull()
  })
})
