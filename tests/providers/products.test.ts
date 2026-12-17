import { describe, expect, it } from 'vitest'
import {
  areaDiscussionItem,
  bullets,
  convectiveOutlookItem,
  hazardousOutlookItem,
  headlines,
  longRangeItem,
  mesoscaleDiscussionItem,
  normalizeProduct,
  officeId,
  productBody,
  section,
  sentenceCase,
  signature,
  tropicalOutlookItem,
  validUntil,
  wpcDiscussionItem
} from '../../server/providers/nws/products'
import type { NwsProductResponse } from '../../server/providers/nws/products'
import * as texts from '../fixtures/products'

function product(text: string, overrides: Partial<NwsProductResponse> = {}): NwsProductResponse {
  return {
    id: '4a01ab77-3427-439f-baa9-10b2d3a7a7c3',
    issuingOffice: 'KLOT',
    issuanceTime: '2026-12-17T12:10:00+00:00',
    productCode: 'AFD',
    productName: 'Area Forecast Discussion',
    productText: text,
    ...overrides
  }
}

describe('product text', () => {
  it('drops the transmission header and keeps the rest as written', () => {
    const body = productBody(texts.areaDiscussion)
    expect(body.startsWith('Area Forecast Discussion\nNational Weather Service Chicago/Romeoville, IL')).toBe(true)
    expect(body).not.toMatch(/^000|FXUS63|AFDLOT/m)
  })

  it('drops a header whose AWIPS line runs straight into the text', () => {
    expect(productBody(texts.longRange).split('\n')[0]).toBe('Prognostic Discussion for 6 to 10 and 8 to 14 day outlooks')
  })

  it('reads the office signature', () => {
    expect(signature(productBody(texts.areaDiscussion))).toBe('National Weather Service Chicago/Romeoville, IL')
    expect(signature(productBody(texts.shortRange))).toBe('NWS Weather Prediction Center College Park MD')
  })

  it('reads a section up to its end marker, without office timestamps', () => {
    const discussion = section('.DISCUSSION...\nIssued at 124 AM CST Thu Dec 17 2026\n\nFocus is on snow.\n\n&&\n\n.AVIATION...\nVFR', 'DISCUSSION')
    expect(discussion).toBe('Focus is on snow.')
    expect(section('nothing here', 'DISCUSSION')).toBeNull()
  })

  it('splits bullets of any common marker into one line each', () => {
    expect(bullets('- First point\n  wraps here.\n\n- Second.')).toEqual(['First point wraps here.', 'Second.'])
    expect(bullets('1) One\n2) Two')).toEqual(['One', 'Two'])
  })

  it('sentence-cases only all-capital labels', () => {
    expect(sentenceCase('TODAY AND TONIGHT')).toBe('Today and tonight')
    expect(sentenceCase('Already Mixed')).toBe('Already Mixed')
  })

  it('names offices by their three letters', () => {
    expect(officeId('KLOT')).toBe('LOT')
    expect(officeId('PHFO')).toBe('HFO')
    expect(officeId('KWNS')).toBe('WNS')
    expect(officeId(null)).toBeNull()
  })
})

describe('area forecast discussion', () => {
  it('leads with the office\'s key messages, one per bullet', () => {
    const item = areaDiscussionItem(product(texts.areaDiscussion))!
    expect(item.kind).toBe('area-discussion')
    expect(item.agency).toBe('National Weather Service Chicago/Romeoville, IL')
    expect(item.points).toHaveLength(4)
    expect(item.points[0]).toMatch(/^Accumulating snow is expected today with up to 1 to 2 inches possible/)
    expect(item.points[2]).toBe('Breezy conditions are likely Saturday, with southwest winds possibly gusting 25-35 mph at times.')
    expect(item.summary).toBeNull()
    expect(item.productId).toBe(item.id)
    expect(item.issued).toBe('2026-12-17T12:10:00.000Z')
    expect(item.url).toBe('https://forecast.weather.gov/product.php?site=LOT&issuedby=LOT&product=AFD')
  })

  it('falls back to the opening of the discussion when there are no key messages', () => {
    const text = texts.areaDiscussion.replace(/\.KEY MESSAGES\.\.\.[\s\S]*?&&\n/, '')
    const item = areaDiscussionItem(product(text))!
    expect(item.points).toEqual([])
    expect(item.summary).toMatch(/^Focus of the near-term forecast remains on a period of wintery weather/)
  })

  it('is skipped without an id, a time or text', () => {
    expect(areaDiscussionItem(product(texts.areaDiscussion, { id: undefined }))).toBeNull()
    expect(areaDiscussionItem(product(texts.areaDiscussion, { issuanceTime: 'soon' }))).toBeNull()
    expect(areaDiscussionItem(product('', {}))).toBeNull()
  })
})

describe('hazardous weather outlook', () => {
  it('gives one line for today and one for the days after, labelled', () => {
    const item = hazardousOutlookItem(product(texts.hazardousOutlook, { issuingOffice: 'KDVN', productCode: 'HWO' }))!
    expect(item.points).toEqual([
      'Today and tonight: Light accumulating snow and mixed precipitation will lead to slippery travel conditions for the morning commute, particularly on bridges, overpasses and secondary roads across portions of eastern Iowa and northwest Illinois.',
      'Friday through Wednesday: The probability for widespread hazardous weather is low.'
    ])
    expect(item.agency).toBe('National Weather Service Quad Cities IA IL')
    expect(item.url).toContain('site=DVN')
  })
})

describe('WPC discussions', () => {
  it('lead with the headlines and the paragraph after them', () => {
    const item = wpcDiscussionItem(product(texts.shortRange, { issuingOffice: 'KWBC', productCode: 'PMD' }), 'short')!
    expect(item.title).toBe('The next two days')
    expect(item.points).toEqual([
      'Thunderstorms return to South Florida Thursday with heavy rainfall and isolated flooding possible',
      'Lake enhanced snow showers will bring the chance for some light to moderate snow accumulations downwind of the Great Lakes the next couple of days',
      'Atmospheric river to bring heavy rain to the Pacific Northwest along with heavy mountain snow from the Cascades to the northern Rockies'
    ])
    expect(item.summary).toMatch(/^A lingering frontal boundary just south of Florida/)
  })

  it('stop the headlines at a section header such as "...Overview..."', () => {
    const { items } = headlines(productBody(texts.extendedRange))
    expect(items).toHaveLength(2)
    expect(items[0]).toMatch(/^The deepening upper trough will move into western U\.S\./)
    expect(items).not.toContain('Overview')
    const item = wpcDiscussionItem(product(texts.extendedRange), 'extended')!
    expect(item.title).toBe('Days 3 to 7')
    expect(item.summary).toMatch(/^A deepening upper trough progressing from eastern Pacific/)
  })
})

describe('SPC convective outlook', () => {
  it('reads the risk line, its level and the summary', () => {
    const item = convectiveOutlookItem(product(texts.dayOneRisk, { issuingOffice: 'KWNS' }), 1)!
    expect(item.tag).toBe('Marginal risk')
    expect(item.headline).toBe('THERE IS A MARGINAL RISK OF SEVERE THUNDERSTORMS THIS EVENING ACROSS PARTS OF THE MID ATLANTIC COASTAL PLAIN')
    expect(item.summary).toMatch(/^Showers and perhaps a brief thunderstorm or two will continue/)
    expect(item.summary).not.toMatch(/01Z Update/)
    expect(item.url).toBe('https://www.spc.noaa.gov/products/outlook/day1otlk.html')
  })

  it('says so when no severe storms are forecast', () => {
    const item = convectiveOutlookItem(product(texts.dayOneQuiet), 1)!
    expect(item.tag).toBe('No severe storms')
    // The tag says it; the line would only repeat it.
    expect(item.headline).toBeNull()
    expect(item.summary).toBe('Severe thunderstorms are not expected Today.')
  })

  it('says so when no thunderstorms at all are forecast', () => {
    const text = texts.dayOneQuiet.replace('...NO SEVERE THUNDERSTORM AREAS FORECAST...', '...NO THUNDERSTORM AREAS FORECAST...')
    expect(convectiveOutlookItem(product(text), 2)!.tag).toBe('No thunderstorms')
  })

  it('titles day 2 as tomorrow', () => {
    expect(convectiveOutlookItem(product(texts.dayOneQuiet), 2)!.title).toBe('Severe storm outlook for tomorrow')
  })
})

describe('SPC mesoscale discussion', () => {
  it('reads its number, area, concern, summary and end time', () => {
    const item = mesoscaleDiscussionItem(product(texts.mesoscale, { issuanceTime: '2026-12-16T20:17:00+00:00' }))!
    expect(item.title).toBe('Mesoscale discussion 2556')
    expect(item.headline).toBe('Portions of New England')
    expect(item.tag).toBe('Heavy snow')
    expect(item.summary).toMatch(/^A strong upper trough and surface cyclone will deepen/)
    expect(item.validUntil).toBe('2026-12-17T02:15:00.000Z')
    expect(item.url).toBe('https://www.spc.noaa.gov/products/md/md2556.html')
  })

  it('rolls a valid time into the next month', () => {
    expect(validUntil('Valid 312200Z - 010300Z', '2026-12-31T22:00:00Z')).toBe('2027-01-01T03:00:00.000Z')
    expect(validUntil('no valid line', '2026-12-31T22:00:00Z')).toBeNull()
  })
})

describe('CPC outlook', () => {
  it('names both periods and quotes the temperature paragraph', () => {
    const item = longRangeItem(product(texts.longRange, { issuingOffice: 'KWBC' }))!
    expect(item.points).toEqual(['6 to 10 days: Dec 22 - 26 2026', '8 to 14 days: Dec 24 - 30 2026'])
    expect(item.summary).toMatch(/^Positive height anomalies over the Canadian Maritimes and eastern CONUS continue to keep cold Arctic air/)
  })
})

describe('NHC tropical weather outlook', () => {
  const quiet = `
000
ABNT20 KNHC 011131
TWOAT

Tropical Weather Outlook
NWS National Hurricane Center Miami FL
800 AM EDT Mon Jun 1 2026

For the North Atlantic...Caribbean Sea and the Gulf of America:

Tropical cyclone formation is not expected during the next 7 days.

$$
Forecaster Smith
`

  const active = `
000
ABPZ20 KNHC 011131
TWOEP

Tropical Weather Outlook
NWS National Hurricane Center Miami FL
500 AM PDT Mon Jul 1 2026

For the eastern and central North Pacific east of 180 longitude:

1. South of Southern Mexico (EP90):
Showers and thunderstorms have become better organized.
* Formation chance through 48 hours...medium...50 percent.
* Formation chance through 7 days...high...80 percent.

$$
`

  it('quotes the one line when nothing is expected', () => {
    const item = tropicalOutlookItem(product(quiet, { issuingOffice: 'KNHC', productCode: 'TWO' }))!
    expect(item.title).toBe('Atlantic tropical weather outlook')
    expect(item.points).toEqual([])
    expect(item.summary).toBe('Tropical cyclone formation is not expected during the next 7 days.')
  })

  it('lists each disturbance with its seven-day chance', () => {
    const item = tropicalOutlookItem(product(active, { issuingOffice: 'KNHC', productCode: 'TWO' }))!
    expect(item.title).toBe('Eastern Pacific tropical weather outlook')
    expect(item.points).toEqual(['South of Southern Mexico (EP90): formation chance through 7 days high, 80 percent'])
    expect(item.summary).toBeNull()
  })
})

describe('full text', () => {
  it('is served for featured products, with a link to the agency\'s copy', () => {
    const full = normalizeProduct(product(texts.mesoscale, { productCode: 'SWO', issuingOffice: 'KWNS' }))!
    expect(full.text.startsWith('SPC MCD 162017')).toBe(true)
    expect(full.url).toBe('https://www.spc.noaa.gov/products/md/md2556.html')
    expect(normalizeProduct(product(texts.shortRange, { productCode: 'PMD' }))!.url).toContain('disc=pmdspd')
    expect(normalizeProduct(product(texts.longRange, { productCode: 'PMD' }))!.url).toContain('cpc.ncep.noaa.gov')
  })

  it('is refused for any other product', () => {
    expect(normalizeProduct(product('text', { productCode: 'RR1' }))).toBeNull()
  })
})
