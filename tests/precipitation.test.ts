import { describe, expect, it } from 'vitest'
import type { HourlyForecast, MinutelyPrecipitation } from '../shared/types/weather'
import { nowcast, precipitationEvents, rainAmount } from '../shared/utils/precipitation'
import { hourlySeries } from './fixtures/builders'

const START = '2026-12-14T18:00:00.000Z'
const at = (hours: number) => Date.parse(START) + hours * 3600 * 1000

/** 15-minute steps from 18:00, each labelled by its end. Amounts: [liquid mm, snow cm]. */
function quarterHours(amounts: ([number, number] | number | null)[]): MinutelyPrecipitation[] {
  return amounts.map((amount, index) => ({
    time: new Date(Date.parse(START) + (index + 1) * 15 * 60 * 1000).toISOString(),
    precipitation: amount === null ? null : typeof amount === 'number' ? amount : amount[0],
    snowfall: amount === null ? null : typeof amount === 'number' ? 0 : amount[1]
  }))
}

const RAIN: Partial<HourlyForecast> = { condition: 'rain', precipitationProbability: 80, precipitation: 2, rain: 2 }
const SNOW: Partial<HourlyForecast> = { condition: 'snow', precipitationProbability: 80, precipitation: 1, rain: 0, snowfall: 0.7 }

describe('rainAmount', () => {
  it('uses the rain figure when the forecast gives one', () => {
    expect(rainAmount({ precipitation: 3, rain: 1.2, snowfall: 1 })).toBe(1.2)
  })

  it('otherwise takes the water in the snow off the total', () => {
    expect(rainAmount({ precipitation: 3, rain: null, snowfall: 0.7 })).toBe(2)
    expect(rainAmount({ precipitation: 1, snowfall: 0.7 })).toBe(0)
    expect(rainAmount({ precipitation: null, snowfall: null })).toBe(0)
  })
})

describe('nowcast', () => {
  it('is null when nothing is expected', () => {
    expect(nowcast(quarterHours(Array.from({ length: 12 }, () => 0)), START)).toBeNull()
    expect(nowcast([], START)).toBeNull()
  })

  it('is null for one stray trace, but not for drizzle that keeps up', () => {
    expect(nowcast(quarterHours([0, 0, 0.1, 0, 0, 0]), START)).toBeNull()
    expect(nowcast(quarterHours([0, 0, 0.1, 0.1, 0, 0]), START)).not.toBeNull()
    expect(nowcast(quarterHours([0, 0, [0.1, 0.07], 0, 0, 0]), START)).toBeNull()
    expect(nowcast(quarterHours([0, 0, [0.2, 0.14], 0, 0, 0]), START)).not.toBeNull()
  })

  it('is null when the data no longer reaches far enough ahead', () => {
    const steps = quarterHours([1, 1, 1, 1, 1, 1])
    // 45 minutes in, three steps are left.
    expect(nowcast(steps, at(0.75))).toBeNull()
    expect(nowcast(steps, at(0.5))).not.toBeNull()
  })

  it('starts with the step in progress and keeps twelve', () => {
    const result = nowcast(quarterHours(Array.from({ length: 16 }, () => 0.5)), at(0.3))!
    expect(result.steps).toHaveLength(12)
    expect(result.steps[0]).toMatchObject({ start: at(0.25), end: at(0.5) })
  })

  it('says when it starts and stops', () => {
    const result = nowcast(quarterHours([0, 0, 0.4, 0.8, 0.2, 0, 0, 0]), START)!
    expect(result.starts).toBe(at(0.5))
    expect(result.stops).toBe(at(1.25))
    expect(result.kind).toBe('rain')
    expect(result.rain).toBe(1.4)
    expect(result.peak.end).toBe(at(1))
  })

  it('has no start when it is falling already, and no stop when it outlasts the steps', () => {
    const result = nowcast(quarterHours([0.4, 0.4, 0.4, 0.4]), START)!
    expect(result.starts).toBeNull()
    expect(result.stops).toBeNull()
  })

  it('grades rain by its hourly rate', () => {
    // 0.25, 1 and 2.5 mm in a quarter hour are 1, 4 and 10 mm/h.
    const result = nowcast(quarterHours([0.25, 1, 2.5, 0]), START)!
    expect(result.steps.map(step => step.intensity)).toEqual(['light', 'moderate', 'heavy', null])
    const levels = result.steps.map(step => step.level)
    expect(levels[0]).toBeGreaterThan(0)
    expect(levels[0]).toBeLessThan(1 / 3)
    expect(levels[1]).toBeGreaterThan(1 / 3)
    expect(levels[1]).toBeLessThan(2 / 3)
    expect(levels[2]).toBeGreaterThan(2 / 3)
    expect(levels[3]).toBe(0)
  })

  it('never fills past the top of the scale', () => {
    const result = nowcast(quarterHours([40, 0, 0, 0]), START)!
    expect(result.steps[0]!.level).toBe(1)
  })

  it('grades snow by its depth, which is heavy long before the same water would be as rain', () => {
    // 0.7 cm in a quarter hour is 2.8 cm/h of snow from 4 mm/h of water.
    const result = nowcast(quarterHours([[1, 0.7], [0.1, 0.07], 0, 0]), START)!
    expect(result.steps[0]).toMatchObject({ kind: 'snow', intensity: 'heavy' })
    expect(result.steps[1]).toMatchObject({ kind: 'snow', intensity: 'light' })
    expect(result.kind).toBe('snow')
    expect(result.snowfall).toBe(0.77)
    expect(result.rain).toBe(0)
  })

  it('calls it a mix when rain and snow both carry a real share', () => {
    const result = nowcast(quarterHours([1, 1, [1, 0.7], [1, 0.7]]), START)!
    expect(result.kind).toBe('mix')
    expect(result.rain).toBe(2)
    expect(result.snowfall).toBe(1.4)
  })

  it('treats a step with no data as dry', () => {
    const result = nowcast(quarterHours([0.5, null, null, 0.5]), START)!
    expect(result.steps.map(step => step.kind)).toEqual(['rain', null, null, 'rain'])
  })
})

describe('precipitationEvents', () => {
  it('finds nothing in a dry forecast', () => {
    expect(precipitationEvents(hourlySeries(START, 48), START)).toEqual([])
  })

  it('totals a spell of rain, timed by the hours it falls in', () => {
    // Amounts are for the hour ending at each step: steps 4 to 6 are rain from 21:00 to 00:00.
    const hours = hourlySeries(START, 24, index => index >= 4 && index <= 6 ? RAIN : {})
    expect(precipitationEvents(hours, START)).toEqual([
      { start: at(3), end: at(6), kind: 'rain', rain: 6, snowfall: 0, probability: 80, ongoing: false, open: false }
    ])
  })

  it('keeps a short lull inside one event and splits on a long one', () => {
    const wet = new Set([2, 3, 6, 7, 12, 13])
    const events = precipitationEvents(hourlySeries(START, 24, index => wet.has(index) ? RAIN : {}), START)
    expect(events.map(event => [event.start, event.end])).toEqual([[at(1), at(7)], [at(11), at(13)]])
    expect(events[0]!.rain).toBe(8)
  })

  it('tells snow from rain and reports its depth', () => {
    const hours = hourlySeries(START, 24, index => index >= 2 && index <= 5 ? SNOW : {})
    expect(precipitationEvents(hours, START)[0]).toMatchObject({ kind: 'snow', rain: 0, snowfall: 2.8 })
  })

  it('calls rain that turns to snow a mix', () => {
    const hours = hourlySeries(START, 24, index => index === 2 || index === 3 ? RAIN : index === 4 || index === 5 ? SNOW : {})
    expect(precipitationEvents(hours, START)[0]).toMatchObject({ kind: 'mix', rain: 4, snowfall: 1.4 })
  })

  it('names ice and thunderstorms over the amounts', () => {
    const ice = hourlySeries(START, 12, index => index === 3 ? { ...RAIN, condition: 'freezing-rain' } : index === 4 ? RAIN : {})
    expect(precipitationEvents(ice, START)[0]!.kind).toBe('ice')
    const storm = hourlySeries(START, 12, index => index === 3 ? { ...RAIN, condition: 'thunderstorm' } : {})
    expect(precipitationEvents(storm, START)[0]!.kind).toBe('storm')
  })

  it('marks an event that is under way, and counts only what is still to come', () => {
    const hours = hourlySeries(START, 24, index => index >= 1 && index <= 6 ? RAIN : {})
    const [event] = precipitationEvents(hours, at(2.5))
    // The hour in progress is counted whole.
    expect(event).toMatchObject({ start: at(2), end: at(6), ongoing: true, rain: 8 })
  })

  it('marks an event that runs off the end of the forecast', () => {
    const hours = hourlySeries(START, 12, index => index >= 9 ? RAIN : {})
    expect(precipitationEvents(hours, START)[0]).toMatchObject({ end: at(11), open: true })
  })

  it('leaves out hours that are unlikely, and spells too slight to matter', () => {
    const unlikely = hourlySeries(START, 12, index => index === 3 ? { ...RAIN, precipitationProbability: 20 } : {})
    expect(precipitationEvents(unlikely, START)).toEqual([])
    const slight = hourlySeries(START, 12, index => index === 3 ? { ...RAIN, precipitation: 0.1, rain: 0.1 } : {})
    expect(precipitationEvents(slight, START)).toEqual([])
  })

  it('reports no chance when the forecast gives none', () => {
    const hours = hourlySeries(START, 12, index => index === 3 ? { ...RAIN, precipitationProbability: null } : { precipitationProbability: null })
    expect(precipitationEvents(hours, START)[0]!.probability).toBeNull()
  })
})
