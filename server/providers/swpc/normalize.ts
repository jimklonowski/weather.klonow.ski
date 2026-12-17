/**
 * NOAA Space Weather Prediction Center → normalized geomagnetic forecast and alerts. Pure; no I/O.
 */

import type { NewsItem } from '../../../shared/types/weather'
import type { KpForecastStep } from '../types'

/** One row of `noaa-planetary-k-index-forecast.json`. Times are UTC without a zone marker. */
export interface SwpcKpEntry {
  time_tag?: string
  kp?: number | string | null
  /** `observed`, `estimated` or `predicted`. */
  observed?: string
  noaa_scale?: string | null
}

/** The feed has also been published as rows of strings under a header row. */
export type SwpcKpResponse = (SwpcKpEntry | (string | null)[])[]

const STEP_MS = 3 * 3600 * 1000

function parseUtc(text: string | null | undefined): number {
  if (!text) return Number.NaN
  const normalized = text.trim().replace(' ', 'T')
  return Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(normalized) ? normalized : `${normalized}Z`)
}

/** Steps in time order. Rows that cannot be read (including a header row) are skipped. */
export function normalizeKpForecast(raw: SwpcKpResponse | null | undefined): KpForecastStep[] {
  if (!Array.isArray(raw)) return []
  const steps: KpForecastStep[] = []
  for (const row of raw) {
    const entry: SwpcKpEntry = Array.isArray(row)
      ? { time_tag: row[0] ?? undefined, kp: row[1], observed: row[2] ?? undefined }
      : row ?? {}
    const start = parseUtc(entry.time_tag)
    const kp = typeof entry.kp === 'string' ? Number.parseFloat(entry.kp) : entry.kp
    if (!Number.isFinite(start) || typeof kp !== 'number' || !Number.isFinite(kp)) continue
    steps.push({
      start: new Date(start).toISOString(),
      end: new Date(start + STEP_MS).toISOString(),
      kp,
      predicted: entry.observed !== 'observed'
    })
  }
  return steps.sort((a, b) => a.start.localeCompare(b.start))
}

// --- Alerts, watches and warnings (news) -------------------------------------------------------

/** One message of `products/alerts.json`. `issue_datetime` is UTC without a zone marker. */
export interface SwpcAlertEntry {
  product_id?: string
  issue_datetime?: string
  message?: string
}

const MESSAGE_TYPES = ['EXTENDED WARNING', 'CONTINUED ALERT', 'CANCEL WATCH', 'CANCEL WARNING', 'WATCH', 'WARNING', 'ALERT', 'SUMMARY'] as const
const ALERTS_URL = 'https://www.swpc.noaa.gov/products/alerts-watches-and-warnings'

/**
 * Whether a message reaches the NOAA space weather scales (G for geomagnetic storms, S for
 * radiation storms, R for radio blackouts): the level that has effects on the ground, northern
 * lights included. K-index 5 is G1. The many messages below that are for operators.
 */
function reachesScale(title: string, message: string): boolean {
  if (/\b[GSR][1-5]\b/.test(title) || /^NOAA Scale:\s*[GSR][1-5]\b/m.test(message)) return true
  const k = /K-index of (\d)/i.exec(title)?.[1]
  return k !== undefined && Number(k) >= 5
}

/**
 * Recent space weather messages that reach the NOAA scales, newest first, one per product (a
 * repeat or correction of the same watch replaces the earlier one).
 */
export function normalizeSpaceWeatherAlerts(raw: unknown, now: Date, maxAgeHours = 48, limit = 3): NewsItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const items: NewsItem[] = []
  const entries = (raw as SwpcAlertEntry[])
    .map(entry => ({ entry, issued: parseUtc(entry?.issue_datetime) }))
    .filter(({ issued }) => Number.isFinite(issued))
    .sort((a, b) => b.issued - a.issued)

  for (const { entry, issued } of entries) {
    if (now.getTime() - issued > maxAgeHours * 3600 * 1000) break
    const message = (entry.message ?? '').replace(/\r/g, '')
    const lines = message.split('\n').map(line => line.trim())
    const titleLine = lines.find(line => MESSAGE_TYPES.some(type => line.startsWith(`${type}:`)))
    if (!titleLine || !entry.product_id) continue
    const type = MESSAGE_TYPES.find(name => titleLine.startsWith(`${name}:`))!
    const title = titleLine.slice(type.length + 1).trim()
    if (!reachesScale(title, message) || seen.has(entry.product_id)) continue
    seen.add(entry.product_id)

    // "Dec 18:  None (Below G1)   Dec 19:  G1 (Minor)" → one point per day.
    const byDay = lines.findIndex(line => /^Highest Storm Level Predicted by Day/i.test(line))
    const points = byDay === -1
      ? []
      : (lines[byDay + 1] ?? '').split(/\s{3,}/).map(part => part.replace(/\s*:\s+/, ': ').trim()).filter(Boolean)
    const comment = lines.find(line => /^Comment:/i.test(line))?.replace(/^Comment:\s*/i, '').trim()
    const aurora = lines.find(line => /^Aurora - /i.test(line))?.replace(/^Aurora - /i, 'Aurora: ')

    items.push({
      id: `swpc-${entry.product_id}-${issued}`,
      kind: 'space-weather',
      agency: 'Space Weather Prediction Center',
      title,
      tag: type.charAt(0) + type.slice(1).toLowerCase(),
      headline: null,
      points,
      summary: comment || aurora || null,
      issued: new Date(issued).toISOString(),
      productId: null,
      url: ALERTS_URL
    })
    if (items.length >= limit) break
  }
  return items
}
