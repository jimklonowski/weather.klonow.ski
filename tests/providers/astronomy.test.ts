import { describe, expect, it } from 'vitest'
import { compassOctant, spaceStationPasses } from '../../server/providers/astronomy/passes'
import {
  auroraKpThreshold,
  auroras,
  conjunctions,
  darkSpans,
  fullMoon,
  geomagneticLatitude,
  lunarEclipse,
  meteorShowers,
  skyEvents,
  solarEclipse
} from '../../server/providers/astronomy/sky'
import { normalizeElements } from '../../server/providers/celestrak/normalize'
import { normalizeKpForecast } from '../../server/providers/swpc/normalize'
import { kpForecastResponse, spaceStation, spaceStationResponse } from '../fixtures/sky'

const CHICAGO = { latitude: 41.85, longitude: -87.65 }
const LONDON = { latitude: 51.5, longitude: -0.12 }
const BURGOS = { latitude: 42.34, longitude: -3.7 }
const SYDNEY = { latitude: -33.87, longitude: 151.21 }
const TROMSO = { latitude: 69.65, longitude: 18.96 }

const HOUR = 3600 * 1000

/** A two-day window starting at `from`. */
function window(from: string, hours = 48): [Date, Date] {
  return [new Date(from), new Date(Date.parse(from) + hours * HOUR)]
}

/** Minutes between two instants, for comparing against published times. */
function minutesApart(a: string, b: string): number {
  return Math.abs(Date.parse(a) - Date.parse(b)) / 60000
}

describe('darkSpans', () => {
  it('returns each night in the window, dusk to dawn', () => {
    const nights = darkSpans(CHICAGO, ...window('2026-08-12T12:00:00Z'), 12)
    expect(nights).toHaveLength(2)
    // Nautical dusk in Chicago in mid-August is a little after 9 PM CDT (02:00 UTC).
    expect(minutesApart(nights[0]!.start.toISOString(), '2026-08-13T02:02:00Z')).toBeLessThan(5)
    expect(nights[0]!.end.getTime()).toBeGreaterThan(nights[0]!.start.getTime())
  })

  it('is empty under the midnight sun', () => {
    expect(darkSpans(TROMSO, ...window('2026-06-20T00:00:00Z'), 12)).toEqual([])
  })

  it('starts at the window when it opens in darkness', () => {
    const [from, to] = window('2026-12-20T00:00:00Z')
    expect(darkSpans(TROMSO, from, to, 6)[0]?.start).toEqual(from)
  })
})

describe('lunarEclipse', () => {
  // Total lunar eclipse of 3 March 2026: greatest eclipse 11:33 UTC, totality 11:04 to 12:03.
  const march = window('2026-03-02T18:00:00Z')

  it('finds a total eclipse and its totality', () => {
    const eclipse = lunarEclipse(SYDNEY, ...march)
    expect(eclipse?.type).toBe('total')
    expect(minutesApart(eclipse!.time, '2026-03-03T11:33:40Z')).toBeLessThan(2)
    expect(minutesApart(eclipse!.totalStart!, '2026-03-03T11:04:00Z')).toBeLessThan(3)
    expect(minutesApart(eclipse!.totalEnd!, '2026-03-03T12:03:00Z')).toBeLessThan(3)
  })

  it('ends the visible span when the Moon gets too low', () => {
    // In Chicago the Moon is setting as totality ends, a little after 6 AM, with more than an
    // hour of the partial phase still to run. Sydney, with the Moon high, sees all of it.
    const chicago = lunarEclipse(CHICAGO, ...march)
    const sydney = lunarEclipse(SYDNEY, ...march)
    expect(chicago?.type).toBe('total')
    expect(Date.parse(chicago!.end)).toBeLessThan(Date.parse('2026-03-03T12:15:00Z'))
    expect(Date.parse(sydney!.end)).toBeGreaterThan(Date.parse('2026-03-03T13:10:00Z'))
    expect(chicago!.start).toBe(sydney!.start)
  })

  it('is absent where the Moon is below the horizon throughout', () => {
    expect(lunarEclipse(LONDON, ...march)).toBeNull()
  })

  it('reports a partial eclipse as partial', () => {
    // 28 August 2026: 93% of the Moon's diameter in the umbra, greatest at 04:13 UTC.
    const eclipse = lunarEclipse(CHICAGO, ...window('2026-08-27T12:00:00Z'))
    expect(eclipse).toMatchObject({ type: 'partial', totalStart: null, totalEnd: null })
    expect(minutesApart(eclipse!.time, '2026-08-28T04:13:00Z')).toBeLessThan(2)
  })

  it('is absent when no eclipse falls in the window', () => {
    expect(lunarEclipse(CHICAGO, ...window('2026-12-15T12:00:00Z'))).toBeNull()
  })
})

describe('solarEclipse', () => {
  // Total solar eclipse of 12 August 2026; the path of totality crosses northern Spain.
  const august = window('2026-08-11T12:00:00Z')

  it('is total inside the path', () => {
    const eclipse = solarEclipse(BURGOS, ...august)
    expect(eclipse).toMatchObject({ type: 'total', obscuration: 1 })
    expect(minutesApart(eclipse!.time, '2026-08-12T18:29:00Z')).toBeLessThan(3)
  })

  it('is partial outside it, with the share of the Sun covered', () => {
    const eclipse = solarEclipse(LONDON, ...august)
    expect(eclipse?.type).toBe('partial')
    expect(eclipse!.obscuration).toBeGreaterThan(0.88)
    expect(eclipse!.obscuration).toBeLessThan(0.95)
  })

  it('is absent where the eclipse cannot be seen, and when there is none', () => {
    expect(solarEclipse(SYDNEY, ...august)).toBeNull()
    expect(solarEclipse(CHICAGO, ...august)).toBeNull()
    expect(solarEclipse(CHICAGO, ...window('2026-12-15T12:00:00Z'))).toBeNull()
  })
})

describe('fullMoon', () => {
  it('pins the full moon to the nearest moonrise', () => {
    // Full on 24 December 2026 at 01:28 UTC: the evening of the 23rd in Chicago.
    const moon = fullMoon(CHICAGO, ...window('2026-12-23T12:00:00Z'))
    expect(minutesApart(moon!.fullAt, '2026-12-24T01:28:00Z')).toBeLessThan(3)
    expect(moon!.time.slice(0, 13)).toBe('2026-12-23T21')
    expect(moon!.start).toBe(moon!.time)
    expect(Date.parse(moon!.end)).toBeGreaterThan(Date.parse('2026-12-24T12:00:00Z'))
  })

  it('flags a full moon near perigee as a supermoon', () => {
    expect(fullMoon(CHICAGO, ...window('2026-12-23T12:00:00Z'))?.supermoon).toBe(true)
    // The full moon of 29 June 2026 is near apogee.
    expect(fullMoon(CHICAGO, ...window('2026-06-29T12:00:00Z'))?.supermoon).toBe(false)
  })

  it('is absent away from full moon', () => {
    expect(fullMoon(CHICAGO, ...window('2026-12-15T12:00:00Z'))).toBeNull()
  })

  it('is absent where the Moon neither rises nor sets that day', () => {
    expect(fullMoon(TROMSO, ...window('2026-12-23T12:00:00Z'))).toBeNull()
  })
})

describe('meteorShowers', () => {
  const showersAt = (point: typeof CHICAGO, from: string) => {
    const [start, end] = window(from)
    return meteorShowers(point, start, end, darkSpans(point, start, end, 12))
  }

  it('lists a shower on the night nearest its maximum, timed to when the radiant is highest', () => {
    const [geminids] = showersAt(CHICAGO, '2026-12-13T18:00:00Z')
    expect(geminids).toMatchObject({ kind: 'meteor-shower', name: 'Geminid', zenithalHourlyRate: 120 })
    expect(geminids!.peak.slice(0, 10)).toBe('2026-12-13')
    // The Geminid radiant is highest around 2 AM local time.
    expect(minutesApart(geminids!.time, '2026-12-14T08:00:00Z')).toBeLessThan(45)
  })

  it('leaves out a shower whose radiant stays low or below the horizon', () => {
    expect(showersAt(CHICAGO, '2026-08-12T12:00:00Z').map(shower => shower.name)).toEqual(['Perseid'])
    expect(showersAt(SYDNEY, '2026-08-12T12:00:00Z')).toEqual([])
  })

  it('lists nothing between showers, or without a night', () => {
    expect(showersAt(CHICAGO, '2026-09-10T12:00:00Z')).toEqual([])
    const [from, to] = window('2026-12-13T18:00:00Z')
    expect(meteorShowers(CHICAGO, from, to, [])).toEqual([])
  })
})

describe('conjunctions', () => {
  it('finds two planets close together at dusk', () => {
    // Venus passes Mars in the evening sky on 24 November 2027.
    const [pair] = conjunctions(CHICAGO, ...window('2027-11-24T12:00:00Z', 24))
    expect(pair).toMatchObject({ kind: 'conjunction', bodies: ['Venus', 'Mars'], when: 'evening', direction: 'SW' })
    expect(pair!.separation).toBeLessThan(1)
  })

  it('lists a pair once per window', () => {
    const pairs = conjunctions(CHICAGO, ...window('2027-11-23T12:00:00Z'))
    expect(pairs.filter(pair => pair.bodies.join('+') === 'Venus+Mars')).toHaveLength(1)
  })

  it('finds nothing on an ordinary night', () => {
    expect(conjunctions(CHICAGO, ...window('2026-12-15T12:00:00Z'))).toEqual([])
  })
})

describe('aurora', () => {
  const forecast = normalizeKpForecast(kpForecastResponse)
  const nightsFor = (point: typeof CHICAGO) => darkSpans(point, ...window('2026-12-15T18:00:00Z'), 12)

  it('measures latitude from the geomagnetic pole, not the geographic one', () => {
    expect(geomagneticLatitude(CHICAGO)).toBeCloseTo(50.8, 0)
    expect(geomagneticLatitude(SYDNEY)).toBeLessThan(-35)
  })

  it('needs a stronger storm the further a place is from the pole', () => {
    expect(auroraKpThreshold(TROMSO)).toBe(2)
    expect(auroraKpThreshold(LONDON)!).toBeGreaterThan(5)
    expect(auroraKpThreshold(CHICAGO)!).toBeGreaterThan(auroraKpThreshold(LONDON)!)
    expect(auroraKpThreshold(BURGOS)).toBeNull()
  })

  it('reports the dark hours in which the forecast is strong enough', () => {
    const [event] = auroras(CHICAGO, forecast, nightsFor(CHICAGO))
    expect(event).toMatchObject({ kind: 'aurora', kp: 7, hemisphere: 'north' })
    // Kp 6.67 and 7 cover 00:00 to 06:00 UTC, all of it after dark in Chicago.
    expect(event!.start).toBe('2026-12-16T00:00:00.000Z')
    expect(event!.end).toBe('2026-12-16T06:00:00.000Z')
  })

  it('reports nothing where the storm does not reach', () => {
    expect(auroras(BURGOS, forecast, nightsFor(BURGOS))).toEqual([])
    expect(auroras(CHICAGO, forecast.filter(step => step.kp < 6), nightsFor(CHICAGO))).toEqual([])
  })
})

describe('normalizeKpForecast', () => {
  it('reads three-hour steps as UTC and skips unusable rows', () => {
    const steps = normalizeKpForecast(kpForecastResponse)
    expect(steps).toHaveLength(5)
    expect(steps[0]).toEqual({ start: '2026-12-15T18:00:00.000Z', end: '2026-12-15T21:00:00.000Z', kp: 2.33, predicted: false })
    expect(steps[2]).toMatchObject({ kp: 6.67, predicted: true })
  })

  it('reads the older rows-of-strings layout, header included', () => {
    const steps = normalizeKpForecast([
      ['time_tag', 'kp', 'observed', 'noaa_scale'],
      ['2026-12-16 00:00:00', '5.33', 'predicted', 'G1']
    ])
    expect(steps).toEqual([{ start: '2026-12-16T00:00:00.000Z', end: '2026-12-16T03:00:00.000Z', kp: 5.33, predicted: true }])
  })

  it('answers an empty list for anything else', () => {
    expect(normalizeKpForecast(null)).toEqual([])
    expect(normalizeKpForecast({} as never)).toEqual([])
  })
})

describe('normalizeElements', () => {
  it('takes the element set out of its array and reads the epoch as UTC', () => {
    const elements = normalizeElements(spaceStationResponse)
    expect(elements).toMatchObject({ name: 'ISS (ZARYA)', epoch: '2026-12-15T04:37:52.799Z' })
    expect(elements!.elements.NORAD_CAT_ID).toBe(25544)
  })

  it('answers null when there is nothing usable', () => {
    expect(normalizeElements([])).toBeNull()
    expect(normalizeElements('No GP data found')).toBeNull()
    expect(normalizeElements([{ OBJECT_NAME: 'ISS (ZARYA)' }])).toBeNull()
  })
})

describe('spaceStationPasses', () => {
  const [from, to] = window('2026-12-15T14:00:00Z')
  const nights = darkSpans(CHICAGO, from, to, 6)
  const passes = spaceStationPasses(spaceStation, CHICAGO, nights)

  it('finds passes that are high, sunlit and in darkness', () => {
    expect(passes.length).toBeGreaterThan(0)
    for (const pass of passes) {
      expect(pass.maxElevation).toBeGreaterThanOrEqual(30)
      expect(pass.maxElevation).toBeLessThanOrEqual(90)
      const minutes = (Date.parse(pass.end) - Date.parse(pass.start)) / 60000
      expect(minutes).toBeGreaterThanOrEqual(1)
      expect(minutes).toBeLessThan(8)
      expect(nights.some(night => Date.parse(pass.start) >= night.start.getTime() && Date.parse(pass.end) <= night.end.getTime())).toBe(true)
    }
  })

  it('says where the station appears and where it leaves', () => {
    // Before dawn on 16 December it crosses the northern sky from north-west to north-east.
    const morning = passes.find(pass => pass.start.startsWith('2026-12-16T11:5'))
    expect(morning).toMatchObject({ from: 'NW', to: 'NE', maxElevation: 36 })
  })

  it('does not predict from an orbit that has gone stale', () => {
    const later = darkSpans(CHICAGO, ...window('2027-02-01T14:00:00Z'), 6)
    expect(spaceStationPasses(spaceStation, CHICAGO, later)).toEqual([])
  })

  it('answers nothing for elements it cannot read', () => {
    expect(spaceStationPasses({ name: 'x', epoch: 'never', elements: {} }, CHICAGO, nights)).toEqual([])
  })
})

describe('compassOctant', () => {
  it('names the nearest of eight compass points', () => {
    expect(compassOctant(0)).toBe('N')
    expect(compassOctant(359)).toBe('N')
    expect(compassOctant(44)).toBe('NE')
    expect(compassOctant(225)).toBe('SW')
    expect(compassOctant(-90)).toBe('W')
  })
})

describe('skyEvents', () => {
  it('gathers every kind, soonest first, and takes the optional layers when given', () => {
    const now = new Date('2026-12-15T18:00:00Z')
    const events = skyEvents(CHICAGO, now, { kpForecast: normalizeKpForecast(kpForecastResponse), spaceStation })
    expect(events.map(event => event.kind)).toContain('aurora')
    expect(events.map(event => event.kind)).toContain('space-station')
    expect(events.map(event => event.time)).toEqual(events.map(event => event.time).sort())
  })

  it('works from astronomy alone', () => {
    const events = skyEvents(CHICAGO, new Date('2026-12-23T12:00:00Z'))
    expect(events.map(event => event.kind)).toEqual(['full-moon'])
  })
})
