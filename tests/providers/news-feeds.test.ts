import { describe, expect, it } from 'vitest'
import { normalizeStorms } from '../../server/providers/nhc/normalize'
import { normalizeSpaceWeatherAlerts } from '../../server/providers/swpc/normalize'

/** Messages in the shape of SWPC's products/alerts.json (December 2026). */
const watch = {
  product_id: 'A20F',
  issue_datetime: '2026-12-17 08:37:23.853',
  message: 'Space Weather Message Code: WATA20\r\nSerial Number: 1143\r\nIssue Time: 2026 Dec 17 0837 UTC\r\n\r\n'
    + 'WATCH: Geomagnetic Storm Category G1 Predicted \nHighest Storm Level Predicted by Day:\n'
    + 'Dec 18:  None (Below G1)   Dec 19:  None (Below G1)   Dec 20:  G1 (Minor)   \n'
    + 'THIS SUPERSEDES ANY/ALL PRIOR WATCHES IN EFFECT\n'
    + 'Comment: Potential impact of a CME that left the Sun early 17 Dec.\n\nCORRECTED\r\n\r\n'
    + 'NOAA Space Weather Scale descriptions can be found at\r\nwww.swpc.noaa.gov/noaa-scales-explanation\r\n\r\n'
    + 'Potential Impacts: Area of impact primarily poleward of 60 degrees Geomagnetic Latitude.\r\n'
    + 'Aurora - Aurora may be visible at high latitudes, i.e., northern tier of the U.S. such as northern Michigan and Maine.'
}

/** The uncorrected first issue of the same watch, a minute earlier. */
const earlierWatch = { ...watch, issue_datetime: '2026-12-17 08:36:08.173', message: watch.message.replace('Comment: Potential impact of a CME that left the Sun early 17 Dec.', 'Comment: ') }

const kIndex4 = {
  product_id: 'K04A',
  issue_datetime: '2026-12-17 06:00:09.857',
  message: 'Space Weather Message Code: ALTK04\r\nSerial Number: 2200\r\n\r\nALERT: Geomagnetic K-index of 4 \r\nThreshold Reached: 2026 Dec 17 0559 UTC'
}

const kIndex5 = {
  product_id: 'K05A',
  issue_datetime: '2026-12-17 07:00:00.000',
  message: 'Space Weather Message Code: ALTK05\r\n\r\nALERT: Geomagnetic K-index of 5 \r\nNOAA Scale: G1 - Minor'
}

const protons = {
  product_id: 'P10A',
  issue_datetime: '2026-12-15 07:00:00.000',
  message: 'Space Weather Message Code: ALTPX1\r\n\r\nALERT: Proton Event 10MeV Integral Flux exceeded 10pfu\r\nNOAA Scale: S1 - Minor'
}

describe('space weather alerts', () => {
  const now = new Date('2026-12-17T12:00:00Z')

  it('keep what reaches the NOAA scales, newest first, one per product', () => {
    const items = normalizeSpaceWeatherAlerts([kIndex4, earlierWatch, watch, kIndex5, protons], now)
    expect(items.map(item => item.title)).toEqual([
      'Geomagnetic Storm Category G1 Predicted',
      'Geomagnetic K-index of 5'
    ])
  })

  it('read the watch: its type, the level by day and the comment', () => {
    const [item] = normalizeSpaceWeatherAlerts([watch], now)
    expect(item).toMatchObject({
      kind: 'space-weather',
      agency: 'Space Weather Prediction Center',
      tag: 'Watch',
      points: ['Dec 18: None (Below G1)', 'Dec 19: None (Below G1)', 'Dec 20: G1 (Minor)'],
      summary: 'Potential impact of a CME that left the Sun early 17 Dec.',
      issued: '2026-12-17T08:37:23.853Z',
      productId: null
    })
  })

  it('fall back to the aurora line when there is no comment', () => {
    const [item] = normalizeSpaceWeatherAlerts([earlierWatch], now)
    expect(item?.summary).toMatch(/^Aurora: Aurora may be visible at high latitudes/)
  })

  it('drop messages older than two days', () => {
    // Issued 2026-12-15 07:00 UTC.
    expect(normalizeSpaceWeatherAlerts([protons], new Date('2026-12-17T06:00:00Z'))).toHaveLength(1)
    expect(normalizeSpaceWeatherAlerts([protons], new Date('2026-12-17T08:00:00Z'))).toEqual([])
  })

  it('answer nothing for a response that is not a list', () => {
    expect(normalizeSpaceWeatherAlerts({ error: true }, now)).toEqual([])
  })
})

describe('active tropical cyclones', () => {
  it('answer an empty list when the tropics are quiet', () => {
    expect(normalizeStorms({ activeStorms: [] })).toEqual([])
  })

  it('answer null for an unexpected response, which is not "quiet"', () => {
    expect(normalizeStorms({})).toBeNull()
    expect(normalizeStorms(null)).toBeNull()
  })

  it('name each storm by its classification and link its latest public advisory', () => {
    const items = normalizeStorms({
      activeStorms: [
        {
          id: 'al052026',
          binNumber: 'AT5',
          name: 'Ernesto',
          classification: 'HU',
          lastUpdate: '2026-08-14T21:00:00.000Z',
          publicAdvisory: { advNum: '10', issuance: '2026-08-14T21:00:00.000Z', url: 'https://www.nhc.noaa.gov/text/refresh/MIATCPAT5+shtml/142049.shtml' }
        },
        { id: 'cp012026', binNumber: 'CP1', name: 'Hone', classification: 'TS', lastUpdate: '2026-08-14T22:00:00.000Z' },
        { id: 'broken' }
      ]
    })
    expect(items).toEqual([
      {
        id: 'nhc-cp012026-2026-08-14T22:00:00.000Z',
        kind: 'tropical-storm',
        agency: 'Central Pacific Hurricane Center',
        title: 'Tropical Storm Hone',
        tag: 'Tropical Storm',
        headline: null,
        points: [],
        summary: null,
        issued: '2026-08-14T22:00:00.000Z',
        productId: null,
        url: 'https://www.nhc.noaa.gov/'
      },
      {
        id: 'nhc-al052026-10',
        kind: 'tropical-storm',
        agency: 'National Hurricane Center',
        title: 'Hurricane Ernesto',
        tag: 'Hurricane',
        headline: 'Public advisory 10',
        points: [],
        summary: null,
        issued: '2026-08-14T21:00:00.000Z',
        productId: null,
        url: 'https://www.nhc.noaa.gov/text/refresh/MIATCPAT5+shtml/142049.shtml'
      }
    ])
  })
})
