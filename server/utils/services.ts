/**
 * Cached access to the providers. API routes call these, never a provider directly.
 * See `cache.ts` for the freshness rules.
 */

import type { H3Event } from 'h3'
import type {
  AirQuality,
  AlertsResult,
  Forecast,
  LocalNews,
  NationalNews,
  NewsItem,
  NewsProduct,
  ObservationResult,
  RadarFrameSet,
  RadarWarningsResult,
  SkyResult,
  WeatherLocation
} from '#shared/types/weather'
import { coordinatesToken, formatCoordinates, parseLocationToken, roundCoordinate } from '#shared/utils/location'
import { providers } from '../providers'
import { skyEvents } from '../providers/astronomy/sky'
import { SOURCES } from '../providers/sources'

const MINUTE = 60
const HOUR = 3600
const DAY = 24 * HOUR

/** Seconds each payload stays fresh / may be served stale; also drives the HTTP cache headers. */
export const CACHE_TTL = {
  forecast: { maxAge: 10 * MINUTE, staleMaxAge: 2 * HOUR },
  observation: { maxAge: 5 * MINUTE, staleMaxAge: 30 * MINUTE },
  // Alerts are the one payload where minutes matter: nothing older than 3 minutes is ever served.
  alerts: { maxAge: MINUTE, staleMaxAge: 2 * MINUTE },
  airQuality: { maxAge: 30 * MINUTE, staleMaxAge: 3 * HOUR },
  search: { maxAge: DAY, staleMaxAge: 7 * DAY },
  place: { maxAge: 30 * DAY, staleMaxAge: 30 * DAY },
  point: { maxAge: 7 * DAY, staleMaxAge: 7 * DAY },
  radar: { maxAge: MINUTE, staleMaxAge: 5 * MINUTE },
  // Warnings on the radar map follow the alerts rule: nothing older than 3 minutes.
  warnings: { maxAge: MINUTE, staleMaxAge: 2 * MINUTE },
  // Discussions are issued a few times a day; mesoscale discussions every hour or so in active weather.
  nationalNews: { maxAge: 5 * MINUTE, staleMaxAge: 30 * MINUTE },
  localNews: { maxAge: 10 * MINUTE, staleMaxAge: HOUR },
  // A product's text never changes once issued (a correction is a new product).
  product: { maxAge: 30 * DAY, staleMaxAge: 0 },
  // Positions in the sky are computed here, not fetched; they are cached to save the arithmetic.
  sky: { maxAge: 30 * MINUTE, staleMaxAge: 3 * HOUR },
  kpForecast: { maxAge: 30 * MINUTE, staleMaxAge: 6 * HOUR },
  // CelesTrak republishes every few hours and asks clients not to poll faster than that.
  orbit: { maxAge: 6 * HOUR, staleMaxAge: 3 * DAY }
} as const

/**
 * Part of the cache name for payloads whose stored shape has changed. Raising it stops a new
 * deploy from reading entries an older one wrote, which would lack the new fields.
 */
const SHAPE = 'v3'

/** Nearby visitors share a cache entry: 2 decimals ≈ 1.1 km, 3 ≈ 110 m. */
function pointKey(latitude: number, longitude: number, digits: number): string {
  return `${roundCoordinate(latitude, digits)},${roundCoordinate(longitude, digits)}`
}

function rounded(latitude: number, longitude: number, digits: number) {
  return { latitude: roundCoordinate(latitude, digits), longitude: roundCoordinate(longitude, digits) }
}

export function getForecast(event: H3Event, latitude: number, longitude: number): Promise<Forecast> {
  return cached({ event, name: `forecast-${SHAPE}`, key: pointKey(latitude, longitude, 2), ...CACHE_TTL.forecast },
    () => providers.forecast.getForecast(rounded(latitude, longitude, 2)))
}

export function getAirQuality(event: H3Event, latitude: number, longitude: number): Promise<AirQuality> {
  return cached({ event, name: `air-quality-${SHAPE}`, key: pointKey(latitude, longitude, 2), ...CACHE_TTL.airQuality },
    () => providers.airQuality.getAirQuality(rounded(latitude, longitude, 2)))
}

/**
 * What can be seen in the sky from the point over the next two days.
 *
 * The astronomy is computed locally and cannot fail. The two layers that need an upstream (the
 * geomagnetic forecast for aurora, the space station's orbit) are each optional: when one cannot
 * be loaded it is named in `unavailable` and the rest is still returned.
 */
export function getSky(event: H3Event, latitude: number, longitude: number): Promise<SkyResult> {
  return cached({ event, name: 'sky', key: pointKey(latitude, longitude, 2), ...CACHE_TTL.sky }, async () => {
    const [kpForecast, spaceStation] = await Promise.allSettled([
      cached({ event, name: 'kp-forecast', key: 'planetary', ...CACHE_TTL.kpForecast }, () => providers.spaceWeather.getKpForecast()),
      cached({ event, name: 'orbit', key: 'space-station', ...CACHE_TTL.orbit }, () => providers.orbits.getSpaceStation())
    ])

    const unavailable: SkyResult['unavailable'] = []
    if (kpForecast.status === 'rejected') unavailable.push('aurora')
    if (spaceStation.status === 'rejected') unavailable.push('space-station')
    for (const layer of [kpForecast, spaceStation]) {
      if (layer.status === 'rejected') console.warn('[sky] layer unavailable:', (layer.reason as Error)?.message)
    }

    const now = new Date()
    return {
      events: skyEvents(rounded(latitude, longitude, 2), now, {
        kpForecast: kpForecast.status === 'fulfilled' ? kpForecast.value : null,
        spaceStation: spaceStation.status === 'fulfilled' ? spaceStation.value : null
      }),
      unavailable,
      sources: [SOURCES.astronomy, SOURCES.swpc, SOURCES.celestrak],
      fetchedAt: now.toISOString()
    }
  })
}

export function getAlerts(event: H3Event, latitude: number, longitude: number): Promise<AlertsResult> {
  return cached({ event, name: 'alerts', key: pointKey(latitude, longitude, 3), ...CACHE_TTL.alerts }, async () => {
    const { supported, value } = await providers.alerts.getAlerts(rounded(latitude, longitude, 3))
    return { supported, status: 'ok', alerts: value, source: SOURCES.nws, fetchedAt: new Date().toISOString() }
  })
}

export function getObservation(event: H3Event, latitude: number, longitude: number): Promise<ObservationResult> {
  return cached({ event, name: 'observation', key: pointKey(latitude, longitude, 2), ...CACHE_TTL.observation }, async () => {
    const { supported, value } = await providers.observations.getLatestObservation(rounded(latitude, longitude, 2))
    return { supported, status: 'ok', observation: value, fetchedAt: new Date().toISOString() }
  })
}

export function searchLocations(event: H3Event, query: string): Promise<WeatherLocation[]> {
  return cached({ event, name: 'location-search', key: encodeURIComponent(query.toLowerCase()), ...CACHE_TTL.search },
    () => providers.geocoding.search(query))
}

/**
 * Resolves a URL token to a location. Returns null for a malformed token or an unknown place.
 */
export async function resolveLocation(event: H3Event, token: string): Promise<WeatherLocation | null> {
  const parsed = parseLocationToken(token)
  if (!parsed) return null

  if (parsed.kind === 'place') {
    return cached({ event, name: 'location-place', key: String(parsed.geocoderId), ...CACHE_TTL.place },
      () => providers.geocoding.getById(parsed.geocoderId))
  }

  const latitude = roundCoordinate(parsed.latitude)
  const longitude = roundCoordinate(parsed.longitude)
  // Naming a point is a nicety: if the lookup fails, the coordinates are the label. The failure
  // is caught out here so that it is not cached as "this point has no name".
  const place = await cached({ event, name: 'location-point', key: pointKey(latitude, longitude, 2), ...CACHE_TTL.point },
    () => providers.observations.describePoint({ latitude, longitude })).catch(() => null)

  return {
    id: coordinatesToken(latitude, longitude),
    kind: 'coordinates',
    name: place?.name ?? formatCoordinates(latitude, longitude),
    admin1: place?.admin1 ?? null,
    country: place ? 'United States' : null,
    countryCode: place ? 'US' : null,
    latitude,
    longitude,
    timezone: place?.timezone ?? null
  }
}

export function getRadarFrames(event: H3Event): Promise<RadarFrameSet> {
  // v2: forecast frames carry clock times and the run they come from.
  return cached({ event, name: 'radar-frames-v2', key: 'conus', ...CACHE_TTL.radar }, () => providers.radar.getFrames())
}

export function getRadarWarnings(event: H3Event): Promise<RadarWarningsResult> {
  return cached({ event, name: 'radar-warnings', key: 'national', ...CACHE_TTL.warnings }, async () => ({
    status: 'ok',
    warnings: await providers.alerts.getWarnings(),
    source: SOURCES.nws,
    fetchedAt: new Date().toISOString()
  }))
}

/**
 * The national centers' products, the active tropical cyclones and space weather messages, newest
 * first. Each feed is optional: one that cannot be loaded is named in `unavailable` and the rest
 * are still returned. Throws only when every feed failed.
 */
export function getNationalNews(event: H3Event): Promise<NationalNews> {
  return cached({ event, name: 'news-national', key: 'us', ...CACHE_TTL.nationalNews }, async () => {
    const now = new Date()
    const [products, storms, space] = await Promise.allSettled([
      providers.news.getNationalProducts(now),
      providers.tropical.getActiveStorms(),
      providers.spaceWeather.getAlerts(now)
    ])

    const items: NewsItem[] = []
    const unavailable: string[] = []
    if (products.status === 'fulfilled') {
      items.push(...products.value.items)
      unavailable.push(...products.value.unavailable)
    }
    else {
      unavailable.push('nws-products')
    }
    if (storms.status === 'fulfilled') items.push(...storms.value)
    else unavailable.push('nhc-storms')
    if (space.status === 'fulfilled') items.push(...space.value)
    else unavailable.push('swpc-alerts')

    for (const layer of [products, storms, space]) {
      if (layer.status === 'rejected') console.warn('[news] feed unavailable:', (layer.reason as Error)?.message)
    }
    if (!items.length && unavailable.length) throw new UpstreamError('news', 'unavailable', null, 'news: every feed failed')

    return {
      items: items.sort((a, b) => b.issued.localeCompare(a.issued)),
      unavailable,
      tropicsQuiet: storms.status === 'fulfilled' && storms.value.length === 0,
      sources: [SOURCES.nws, SOURCES.wpc, SOURCES.spc, SOURCES.cpc, SOURCES.nhc, SOURCES.swpc],
      fetchedAt: now.toISOString()
    }
  })
}

/** The discussion and outlook of the forecast office responsible for a point (US only). */
export async function getLocalNews(event: H3Event, latitude: number, longitude: number): Promise<LocalNews> {
  const office = await providers.news.getOffice(rounded(latitude, longitude, 2))
  if (!office) return { supported: false, status: 'ok', office: null, officeName: null, items: [], fetchedAt: new Date().toISOString() }
  return cached({ event, name: 'news-office', key: office, ...CACHE_TTL.localNews }, async () => {
    const now = new Date()
    const { officeName, items } = await providers.news.getOfficeProducts(office, now)
    return { supported: true, status: 'ok', office, officeName, items, fetchedAt: now.toISOString() }
  })
}

/** The full text of a featured product; null when there is none by that id. */
export function getNewsProduct(event: H3Event, id: string): Promise<NewsProduct | null> {
  return cached({ event, name: 'news-product', key: id, ...CACHE_TTL.product }, () => providers.news.getProduct(id))
}
