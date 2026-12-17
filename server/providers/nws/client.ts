import type { Coordinates, NewsItem } from '../../../shared/types/weather'
import { isUsableObservation } from '../../../shared/utils/forecast'
import { isLikelyNwsCoverage, roundCoordinate } from '../../../shared/utils/location'
import type { AlertsProvider, NewsProvider, ObservationProvider } from '../types'
import { cached } from '../../utils/cache'
import { fetchUpstream, UpstreamError } from '../../utils/upstream'
import { normalizeAlerts, normalizeObservation, normalizePoint, normalizeStations, normalizeWarnings, WARNING_KINDS } from './normalize'
import type { NwsAlertsResponse, NwsObservationResponse, NwsPoint, NwsPointResponse, NwsStationsResponse } from './normalize'
import {
  areaDiscussionItem,
  convectiveOutlookItem,
  hazardousOutlookItem,
  longRangeItem,
  mesoscaleDiscussionItem,
  normalizeProduct,
  tropicalOutlookItem,
  wpcDiscussionItem
} from './products'
import type { NwsProductListResponse, NwsProductResponse } from './products'

const PROVIDER = 'nws'
const BASE = 'https://api.weather.gov'
const HEADERS = { Accept: 'application/geo+json' }

/** NWS accepts at most four decimals in a point. */
function pointPath(point: Coordinates): string {
  return `${roundCoordinate(point.latitude, 4)},${roundCoordinate(point.longitude, 4)}`
}

/** NWS answers 400/404 for points it does not forecast for. */
function isOutOfCoverage(error: unknown): boolean {
  return error instanceof UpstreamError && error.failure === 'rejected'
}

const WEEK = 7 * 24 * 3600

/** Grid metadata for a point; null when NWS does not cover it. Cached: it never changes. */
function getPoint(latitude: number, longitude: number): Promise<NwsPoint | null> {
  const key = `${roundCoordinate(latitude, 2)},${roundCoordinate(longitude, 2)}`
  // v2: entries carry the forecast office.
  return cached({ name: 'nws-point-v2', key, maxAge: WEEK }, async () => {
    try {
      const raw = await fetchUpstream<NwsPointResponse>(`${BASE}/points/${pointPath({ latitude, longitude })}`, { provider: PROVIDER, headers: HEADERS })
      return normalizePoint(raw)
    }
    catch (error) {
      if (isOutOfCoverage(error)) return null
      throw error
    }
  })
}

function getStations(stationsUrl: string, origin: Coordinates) {
  const key = stationsUrl.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-')
  return cached({ name: 'nws-stations', key, maxAge: WEEK }, async () => {
    const raw = await fetchUpstream<NwsStationsResponse>(stationsUrl, { provider: PROVIDER, headers: HEADERS, query: { limit: 4 } })
    return normalizeStations(raw, origin)
  })
}

export const nwsAlerts: AlertsProvider = {
  async getAlerts(point) {
    if (!isLikelyNwsCoverage(point)) return { supported: false, value: [] }
    try {
      const raw = await fetchUpstream<NwsAlertsResponse>(`${BASE}/alerts/active`, {
        provider: PROVIDER,
        headers: HEADERS,
        query: { point: pointPath(point) }
      })
      return { supported: true, value: normalizeAlerts(raw, point, new Date()) }
    }
    catch (error) {
      if (isOutOfCoverage(error)) return { supported: false, value: [] }
      throw error
    }
  },

  async getWarnings() {
    // Asking only for the warnings that carry their own outline keeps the response to a tenth of
    // the full national list, most of which is zone-based and has no geometry.
    const raw = await fetchUpstream<NwsAlertsResponse>(`${BASE}/alerts/active`, {
      provider: PROVIDER,
      headers: HEADERS,
      query: { status: 'actual', event: Object.keys(WARNING_KINDS).join(',') },
      timeoutMs: 10000
    })
    return normalizeWarnings(raw, new Date())
  }
}

// --- Text products (news) ----------------------------------------------------------------------

const PRODUCT_HEADERS = { Accept: 'application/ld+json' }

/** The newest product of a type from one location (`AFD`/`LOT`, `SWO`/`DY1`); null when there is none. */
async function latestProduct(type: string, location: string): Promise<NwsProductResponse | null> {
  try {
    return await fetchUpstream<NwsProductResponse>(`${BASE}/products/types/${type}/locations/${location}/latest`, {
      provider: PROVIDER,
      headers: PRODUCT_HEADERS
    })
  }
  catch (error) {
    if (isOutOfCoverage(error)) return null
    throw error
  }
}

/** Product headers (no text), newest first. */
async function listProducts(path: string, query?: Record<string, string | number>): Promise<NwsProductResponse[]> {
  const raw = await fetchUpstream<NwsProductListResponse>(`${BASE}${path}`, { provider: PROVIDER, headers: PRODUCT_HEADERS, query })
  return (raw['@graph'] ?? []).filter(product => product.id && product.issuanceTime)
}

function getProductById(id: string): Promise<NwsProductResponse> {
  return fetchUpstream<NwsProductResponse>(`${BASE}/products/${encodeURIComponent(id)}`, { provider: PROVIDER, headers: PRODUCT_HEADERS })
}

function issuedWithin(product: NwsProductResponse, now: Date, hours: number): boolean {
  const issued = Date.parse(product.issuanceTime ?? '')
  return Number.isFinite(issued) && now.getTime() - issued <= hours * 3600 * 1000
}

const HOUR_MS = 3600 * 1000
/** Mesoscale discussions are fetched one by one: at most this many, and only recent ones. */
const MAX_MESOSCALE = 4
const MESOSCALE_WINDOW_HOURS = 6
/** NHC's outlooks by WMO heading: Atlantic, eastern Pacific. */
const TROPICAL_OUTLOOKS = ['ABNT20', 'ABPZ20']

/** SPC's mesoscale discussions that are still in effect, newest first. */
async function activeMesoscaleDiscussions(now: Date): Promise<NewsItem[]> {
  const recent = (await listProducts('/products/types/SWO/locations/MCD'))
    .filter(product => issuedWithin(product, now, MESOSCALE_WINDOW_HOURS))
    .slice(0, MAX_MESOSCALE)
  const items = await Promise.all(recent.map(async product => mesoscaleDiscussionItem(await getProductById(product.id!))))
  return items
    .filter(item => item !== null)
    // A discussion stays current until its valid time; without one, for three hours.
    .filter(item => (item.validUntil ? Date.parse(item.validUntil) : Date.parse(item.issued) + 3 * HOUR_MS) > now.getTime())
    .map(({ validUntil: _, ...item }) => item)
}

/** NHC's latest Atlantic and eastern Pacific outlooks issued in the last day (none out of season). */
async function tropicalOutlooks(now: Date): Promise<NewsItem[]> {
  const recent = (await listProducts('/products', { type: 'TWO', office: 'KNHC', limit: 10 }))
    .filter(product => issuedWithin(product, now, 24))
  const latest = TROPICAL_OUTLOOKS
    .map(heading => recent.find(product => product.wmoCollectiveId === heading))
    .filter(product => product !== undefined)
  const items = await Promise.all(latest.map(async product => tropicalOutlookItem(await getProductById(product.id!))))
  return items.filter(item => item !== null)
}

/** One loader per national feed; the name is what `unavailable` reports. */
const NATIONAL_FEEDS: Record<string, (now: Date) => Promise<NewsItem[]>> = {
  'wpc-short-range': async () => [wpcDiscussionItem(await latestOrThrow('PMD', 'SPD'), 'short')].filter(item => item !== null),
  'wpc-extended': async () => [wpcDiscussionItem(await latestOrThrow('PMD', 'EPD'), 'extended')].filter(item => item !== null),
  'spc-day1': async () => [convectiveOutlookItem(await latestOrThrow('SWO', 'DY1'), 1)].filter(item => item !== null),
  'spc-day2': async () => [convectiveOutlookItem(await latestOrThrow('SWO', 'DY2'), 2)].filter(item => item !== null),
  'spc-mesoscale': activeMesoscaleDiscussions,
  'cpc-6-14-day': async () => [longRangeItem(await latestOrThrow('PMD', 'MRD'))].filter(item => item !== null),
  'nhc-outlook': tropicalOutlooks
}

async function latestOrThrow(type: string, location: string): Promise<NwsProductResponse> {
  const product = await latestProduct(type, location)
  if (!product) throw new UpstreamError(PROVIDER, 'unavailable', null, `${PROVIDER}: no ${type} ${location} product`)
  return product
}

export const nwsProducts: NewsProvider = {
  async getNationalProducts(now) {
    const names = Object.keys(NATIONAL_FEEDS)
    const results = await Promise.allSettled(names.map(name => NATIONAL_FEEDS[name]!(now)))
    const items: NewsItem[] = []
    const unavailable: string[] = []
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') items.push(...result.value)
      else {
        unavailable.push(names[index]!)
        console.warn(`[news] ${names[index]} unavailable:`, (result.reason as Error)?.message)
      }
    })
    return { items, unavailable }
  },

  async getOffice(point) {
    if (!isLikelyNwsCoverage(point)) return null
    const grid = await getPoint(point.latitude, point.longitude)
    return grid?.office ?? null
  },

  async getOfficeProducts(office, now) {
    const [discussion, outlook] = await Promise.all([
      latestProduct('AFD', office),
      // Not every office writes one, and an old one says nothing about today.
      latestProduct('HWO', office).catch(() => null)
    ])
    const items = [
      discussion ? areaDiscussionItem(discussion) : null,
      outlook && issuedWithin(outlook, now, 30) ? hazardousOutlookItem(outlook) : null
    ].filter(item => item !== null)
    const officeName = items[0]?.agency ?? null
    return { officeName, items }
  },

  async getProduct(id) {
    try {
      return normalizeProduct(await getProductById(id))
    }
    catch (error) {
      if (isOutOfCoverage(error)) return null
      throw error
    }
  }
}

export const nwsObservations: ObservationProvider = {
  async getLatestObservation(point) {
    if (!isLikelyNwsCoverage(point)) return { supported: false, value: null }
    const grid = await getPoint(point.latitude, point.longitude)
    if (!grid?.stationsUrl) return { supported: false, value: null }

    const stations = await getStations(grid.stationsUrl, point)
    const now = new Date()
    let lastError: unknown = null

    // Nearest first; stop at the first station with a recent, usable report.
    for (const station of stations.slice(0, 3)) {
      try {
        const raw = await fetchUpstream<NwsObservationResponse>(`${BASE}/stations/${encodeURIComponent(station.id)}/observations/latest`, {
          provider: PROVIDER,
          headers: HEADERS,
          timeoutMs: 5000
        })
        const observation = normalizeObservation(raw, station)
        if (isUsableObservation(observation, now)) return { supported: true, value: observation }
      }
      catch (error) {
        lastError = error
      }
    }

    if (lastError && !isOutOfCoverage(lastError)) throw lastError
    return { supported: true, value: null }
  },

  async describePoint(point) {
    if (!isLikelyNwsCoverage(point)) return null
    const grid = await getPoint(point.latitude, point.longitude)
    if (!grid?.city) return null
    return { name: grid.city, admin1: grid.state, timezone: grid.timezone }
  }
}
