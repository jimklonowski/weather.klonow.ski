import { describe, expect, it } from 'vitest'
import type { AirQualityHour } from '../shared/types/weather'
import { airQualityOutlook, usAqiLevel } from '../shared/utils/airQuality'

const START = '2026-12-14T18:00:00.000Z'
const at = (hours: number) => Date.parse(START) + hours * 3600 * 1000

/** Hourly steps from 18:00. */
function hours(values: (number | null)[]): AirQualityHour[] {
  return values.map((usAqi, index) => ({ time: new Date(at(index)).toISOString(), usAqi }))
}

describe('usAqiLevel', () => {
  it('gives each category the same share of the scale', () => {
    expect(usAqiLevel(25, 2)).toBeCloseTo(0.25)
    expect(usAqiLevel(50, 2)).toBeCloseTo(0.5)
    expect(usAqiLevel(75, 2)).toBeCloseTo(0.75)
    // Very unhealthy runs from 200 to 300: twice as wide as the categories under it.
    expect(usAqiLevel(250, 5)).toBeCloseTo(0.9)
  })

  it('keeps a bar for the cleanest air and stops at the top of the scale', () => {
    expect(usAqiLevel(0, 2)).toBeGreaterThan(0)
    expect(usAqiLevel(180, 2)).toBe(1)
    expect(usAqiLevel(900, 6)).toBe(1)
  })
})

describe('airQualityOutlook', () => {
  it('starts with the hour that contains now', () => {
    const outlook = airQualityOutlook(hours([20, 22, 24, 26]), at(1.5))
    expect(outlook?.steps.map(step => step.usAqi)).toEqual([22, 24, 26])
    expect(outlook?.steps[0]?.time).toBe(at(1))
  })

  it('names the lowest value and the first of the highest', () => {
    const outlook = airQualityOutlook(hours([30, 62, 18, 62, 40]), at(0))
    expect(outlook).toMatchObject({ low: 18, peak: { time: at(1), usAqi: 62 } })
  })

  it('shows two categories for clean air and as many as the peak needs', () => {
    expect(airQualityOutlook(hours([12, 20, 31]), at(0))?.bands).toBe(2)
    expect(airQualityOutlook(hours([80, 132, 90]), at(0))?.bands).toBe(3)
    expect(airQualityOutlook(hours([80, 320]), at(0))?.bands).toBe(6)
  })

  it('leaves a gap where an hour has no value', () => {
    const outlook = airQualityOutlook(hours([20, null, 30]), at(0))
    expect(outlook?.steps.map(step => step.level > 0)).toEqual([true, false, true])
  })

  it('keeps to the count asked for', () => {
    expect(airQualityOutlook(hours(Array.from({ length: 30 }, () => 20)), at(0))?.steps).toHaveLength(24)
  })

  it('is null without at least two hours to show', () => {
    expect(airQualityOutlook([], at(0))).toBeNull()
    expect(airQualityOutlook(hours([20, null, null]), at(0))).toBeNull()
    expect(airQualityOutlook(hours([20, 30, 40]), at(2.5))).toBeNull()
  })
})
