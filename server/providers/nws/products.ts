/**
 * NWS text products (api.weather.gov/products) → news items. Pure functions; no I/O.
 *
 * Forecast discussions and outlooks are free text, but each center writes its own the same way
 * every time: WPC opens with `...headline...` paragraphs, SPC with a risk line and a `...SUMMARY...`,
 * a forecast office with `.KEY MESSAGES...` bullets. The extractors below read those conventions
 * and nothing else: every line they return is the forecasters' own, unedited, and when a product
 * does not follow the convention the item simply carries less (the full text is always one click
 * away).
 */

import type { NewsItem, NewsProduct } from '../../../shared/types/weather'

// --- Raw shapes --------------------------------------------------------------------------------

export interface NwsProductResponse {
  id?: string
  /** WMO heading, e.g. `ABNT20` for NHC's Atlantic outlook. */
  wmoCollectiveId?: string
  issuingOffice?: string
  issuanceTime?: string
  productCode?: string
  productName?: string
  productText?: string
}

export interface NwsProductListResponse {
  '@graph'?: NwsProductResponse[]
}

// --- Text helpers ------------------------------------------------------------------------------

/**
 * The text less its transmission header (`000`, the WMO heading such as `FXUS63 KLOT 171210`,
 * and the AWIPS id such as `AFDLOT`), with line endings and trailing blanks tidied.
 */
export function productBody(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n').map(line => line.trimEnd())
  while (lines.length && !lines[0]) lines.shift()
  if (/^\d{3}$/.test(lines[0] ?? '')) lines.shift()
  if (/^[A-Z]{4}\d{2} [A-Z]{4} \d{6}/.test(lines[0] ?? '')) lines.shift()
  if (/^[A-Z0-9]{4,6}$/.test(lines[0] ?? '')) lines.shift()
  while (lines.length && !lines[0]) lines.shift()
  return lines.join('\n').trimEnd()
}

/** Paragraphs as written (a whitespace-only line counts as blank). */
export function paragraphs(body: string): string[] {
  return body.split(/\n[ \t]*\n/).map(part => part.trim()).filter(Boolean)
}

/** A hard-wrapped paragraph as one line. */
export function unwrap(text: string): string {
  return text.replace(/\s*\n\s*/g, ' ').replace(/ {2,}/g, ' ').trim()
}

/** `...Overview...` → `Overview`; null when the paragraph is not dotted that way. */
function dotted(paragraph: string): string | null {
  const match = /^\.{2,}([\s\S]+?)\.{2,}$/.exec(paragraph)
  return match ? unwrap(match[1]!) : null
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

/** `.KEY MESSAGES...` / `...SUMMARY...` style section header lines. */
const SECTION_HEADER = /^\.{1,3}[A-Z0-9][A-Za-z0-9 /&-]*\.{3}/

/**
 * Text of the section whose header starts with `name` (e.g. `.KEY MESSAGES...`), up to the next
 * section header, `&&` or `$$`. Null when the product has no such section.
 */
export function section(body: string, name: string): string | null {
  const lines = body.split('\n')
  const header = new RegExp(`^\\.{1,3}${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.{3}`, 'i')
  const start = lines.findIndex(line => header.test(line))
  if (start === -1) return null
  // Some headers carry text after the dots (`.DAY ONE...TODAY AND TONIGHT`): that is a label.
  const out: string[] = []
  for (const line of lines.slice(start + 1)) {
    if (SECTION_HEADER.test(line) || /^(&&|\$\$)\s*$/.test(line)) break
    // An office's timestamp for a section it updated: not part of the message.
    if (/^Issued at /i.test(line)) continue
    out.push(line)
  }
  const text = out.join('\n').trim()
  return text || null
}

/** The label after a section header's dots: `.DAY ONE...TODAY AND TONIGHT` → `TODAY AND TONIGHT`. */
function sectionLabel(body: string, name: string): string | null {
  const header = new RegExp(`^\\.{1,3}${name}\\.{3}(.*)$`, 'im')
  const label = header.exec(body)?.[1]?.trim()
  return label || null
}

/** Bulleted items (`- `, `* `, `1) `, `1. `) as single lines. */
export function bullets(text: string): string[] {
  return text
    .split(/\n(?=\s*(?:[-*•]|\d+[.)])\s)/)
    .map(item => unwrap(item.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '')))
    .filter(Boolean)
}

/** Words that keep their capital in a sentence-cased label. */
const PROPER = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/g

/**
 * `FRIDAY THROUGH WEDNESDAY` → `Friday through Wednesday`. Only for all-capital labels; mixed
 * case is left alone. Day and month names keep their capital; other proper nouns cannot be told
 * apart, which is why this is used for short labels only, never for a forecaster's sentences.
 */
export function sentenceCase(text: string): string {
  if (/[a-z]/.test(text)) return text
  const lower = text.toLowerCase().replace(PROPER, word => word.charAt(0).toUpperCase() + word.slice(1))
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

/** The office or center as it signs the product, e.g. `National Weather Service Chicago/Romeoville, IL`. */
export function signature(body: string): string | null {
  const line = body.split('\n').slice(0, 8).find(line => /^(National Weather Service|NWS) /i.test(line))
  return line?.trim() ?? null
}

/** The first plain paragraph after `after` with enough words to say something. */
function firstProse(list: string[], after = 0, minWords = 12): string | null {
  for (const paragraph of list.slice(after)) {
    if (dotted(paragraph) !== null || SECTION_HEADER.test(paragraph)) continue
    if (/^Valid /i.test(paragraph)) continue
    const text = unwrap(paragraph)
    if (wordCount(text) >= minWords) return text
  }
  return null
}

/**
 * WPC's headlines: the run of `...headline...` paragraphs near the top. Short dotted paragraphs
 * (`...Overview...`) are section headers, not headlines, and end the run.
 */
export function headlines(body: string): { items: string[], end: number } {
  const list = paragraphs(body)
  const items: string[] = []
  let end = 0
  for (const [index, paragraph] of list.entries()) {
    const text = dotted(paragraph)
    const isHeadline = text !== null && wordCount(text) >= 6
    if (isHeadline) {
      items.push(text)
      end = index + 1
    }
    else if (items.length) {
      break
    }
  }
  return { items, end }
}

// --- Items -------------------------------------------------------------------------------------

interface ProductMeta {
  id: string
  issued: string
  office: string | null
  body: string
}

function meta(raw: NwsProductResponse): ProductMeta | null {
  if (!raw.id || !raw.productText || !raw.issuanceTime) return null
  const issued = new Date(raw.issuanceTime)
  if (Number.isNaN(issued.getTime())) return null
  return { id: raw.id, issued: issued.toISOString(), office: raw.issuingOffice ?? null, body: productBody(raw.productText) }
}

function item(base: ProductMeta, fields: Omit<NewsItem, 'id' | 'issued' | 'productId'>): NewsItem {
  return { id: base.id, issued: base.issued, productId: base.id, ...fields }
}

/** Three-letter office id: `KLOT` → `LOT`. */
export function officeId(office: string | null | undefined): string | null {
  if (!office) return null
  return /^[KP][A-Z]{3}$/.test(office) ? office.slice(1) : office
}

function officeProductUrl(office: string | null, code: string): string {
  const site = officeId(office)
  return site
    ? `https://forecast.weather.gov/product.php?site=${site}&issuedby=${site}&product=${code}`
    : 'https://www.weather.gov/'
}

/**
 * A forecast office's Area Forecast Discussion: its key messages, or where the office does not
 * write them, the opening of its synopsis or discussion.
 */
export function areaDiscussionItem(raw: NwsProductResponse): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const keyMessages = section(base.body, 'KEY MESSAGES')
  const points = keyMessages ? bullets(keyMessages) : []
  const opening = ['SYNOPSIS', 'WHAT HAS CHANGED', 'SHORT TERM', 'DISCUSSION', 'NEAR TERM']
    .map(name => section(base.body, name))
    .find(Boolean)
  return item(base, {
    kind: 'area-discussion',
    agency: signature(base.body) ?? 'National Weather Service',
    title: 'Area forecast discussion',
    tag: null,
    headline: null,
    points,
    summary: points.length || !opening ? null : firstProse(paragraphs(opening), 0, 8),
    url: officeProductUrl(base.office, 'AFD')
  })
}

/**
 * A forecast office's Hazardous Weather Outlook: one line for today and tonight, one for the
 * days after. Only the first segment is read; later segments cover other parts of the office's
 * area and repeat the format.
 */
export function hazardousOutlookItem(raw: NwsProductResponse): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const firstSegment = base.body.split(/^\$\$\s*$/m)[0] ?? base.body
  const points: string[] = []
  for (const name of ['DAY ONE', 'DAYS TWO THROUGH SEVEN']) {
    const text = section(firstSegment, name)
    if (!text) continue
    const label = sectionLabel(firstSegment, name)
    const sentence = unwrap(text)
    points.push(label ? `${sentenceCase(label)}: ${sentence}` : sentence)
  }
  if (!points.length) return null
  return item(base, {
    kind: 'hazardous-outlook',
    agency: signature(base.body) ?? 'National Weather Service',
    title: 'Hazardous weather outlook',
    tag: null,
    headline: null,
    points,
    summary: null,
    url: officeProductUrl(base.office, 'HWO')
  })
}

/** WPC's short-range (next two days) or extended (days 3–7) forecast discussion. */
export function wpcDiscussionItem(raw: NwsProductResponse, range: 'short' | 'extended'): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const { items, end } = headlines(base.body)
  const list = paragraphs(base.body)
  return item(base, {
    kind: range === 'short' ? 'short-range' : 'extended-range',
    agency: 'Weather Prediction Center',
    title: range === 'short' ? 'The next two days' : 'Days 3 to 7',
    tag: null,
    headline: null,
    points: items,
    summary: firstProse(list, end),
    url: `https://www.wpc.ncep.noaa.gov/discussions/hpcdiscussions.php?disc=${range === 'short' ? 'pmdspd' : 'pmdepd'}`
  })
}

const RISK_LEVELS = ['HIGH', 'MODERATE', 'ENHANCED', 'SLIGHT', 'MARGINAL'] as const

/** SPC's Day 1 or Day 2 convective outlook: the risk line, the risk level and the summary. */
export function convectiveOutlookItem(raw: NwsProductResponse, day: 1 | 2): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const list = paragraphs(base.body)
  // The first dotted paragraph that is not a section header: the outlook's own headline.
  const riskLine = list.map(dotted).find(text => text !== null && wordCount(text) >= 3 && !/^SUMMARY$/i.test(text)) ?? null
  const level = riskLine ? RISK_LEVELS.find(name => riskLine.toUpperCase().includes(`${name} RISK`)) : undefined
  const tag = level
    ? `${sentenceCase(level)} risk`
    : riskLine && /^NO SEVERE/i.test(riskLine)
      ? 'No severe storms'
      : riskLine && /^NO THUNDERSTORM/i.test(riskLine) ? 'No thunderstorms' : null
  const summary = paragraphs(section(base.body, 'SUMMARY') ?? '')[0]
  return item(base, {
    kind: 'convective-outlook',
    agency: 'Storm Prediction Center',
    title: day === 1 ? 'Severe storm outlook for today' : 'Severe storm outlook for tomorrow',
    tag,
    // With no risk area the line only repeats the tag; with one, it says where.
    headline: level ? riskLine : tag ? null : riskLine,
    points: [],
    summary: summary ? unwrap(summary) : null,
    url: `https://www.spc.noaa.gov/products/outlook/day${day}otlk.html`
  })
}

/**
 * When a `Valid 162017Z - 170215Z` span ends, read against the month the product was issued in
 * (a day of month smaller than the issue's rolls into the next month).
 */
export function validUntil(body: string, issued: string): string | null {
  const match = /^Valid \d{6}Z - (\d{2})(\d{2})(\d{2})Z/m.exec(body)
  if (!match) return null
  const issuedAt = new Date(issued)
  const [day, hour, minute] = [Number(match[1]), Number(match[2]), Number(match[3])]
  let end = Date.UTC(issuedAt.getUTCFullYear(), issuedAt.getUTCMonth(), day, hour, minute)
  if (day < issuedAt.getUTCDate()) end = Date.UTC(issuedAt.getUTCFullYear(), issuedAt.getUTCMonth() + 1, day, hour, minute)
  return new Date(end).toISOString()
}

/** One of SPC's mesoscale discussions: which area, what it concerns, and its summary. */
export function mesoscaleDiscussionItem(raw: NwsProductResponse): (NewsItem & { validUntil: string | null }) | null {
  const base = meta(raw)
  if (!base) return null
  const number = /Mesoscale Discussion (\d+)/i.exec(base.body)?.[1] ?? null
  const area = /^Areas? affected\.{3}([\s\S]+?)\n\s*\n/im.exec(base.body)?.[1]
  const concerning = /^Concerning\.{3}([\s\S]+?)\n\s*\n/im.exec(base.body)?.[1]
  const summary = /^SUMMARY\.{3}([\s\S]+?)(?:\n\s*\n|$)/m.exec(base.body)?.[1]
  const headline = area ? unwrap(area) : null
  return {
    ...item(base, {
      kind: 'mesoscale-discussion',
      agency: 'Storm Prediction Center',
      title: number ? `Mesoscale discussion ${Number(number)}` : 'Mesoscale discussion',
      tag: concerning ? unwrap(concerning) : null,
      headline: headline ? headline.charAt(0).toUpperCase() + headline.slice(1) : null,
      points: [],
      summary: summary ? unwrap(summary) : null,
      url: number ? `https://www.spc.noaa.gov/products/md/md${number.padStart(4, '0')}.html` : 'https://www.spc.noaa.gov/products/md/'
    }),
    validUntil: validUntil(base.body, base.issued)
  }
}

/** `DEC 22 - 26 2026` → `Dec 22 - 26 2026`. */
function monthCase(text: string): string {
  return text.replace(/\b([A-Z])([A-Z]{2,})\b/g, (_, first: string, rest: string) => first + rest.toLowerCase())
}

/**
 * CPC's 6–10 and 8–14 day outlook discussion: the two periods, and the paragraph on temperature
 * (the discussion opens with the upper-air pattern, which is for forecasters).
 */
export function longRangeItem(raw: NwsProductResponse): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const periods = [...base.body.matchAll(/^(6-10|8-14) DAY OUTLOOK FOR (.+)$/gm)]
    .map(match => `${match[1]!.replace('-', ' to ')} days: ${monthCase(match[2]!.trim())}`)
  const list = paragraphs(base.body)
  const start = list.findIndex(paragraph => /^6-10 DAY OUTLOOK/m.test(paragraph))
  const prose = list.slice(Math.max(0, start)).filter(paragraph => !/^\d+-\d+ DAY OUTLOOK/.test(paragraph))
  const temperature = prose.find(paragraph => /temperature/i.test(paragraph) && wordCount(paragraph) >= 20)
  return item(base, {
    kind: 'long-range',
    agency: 'Climate Prediction Center',
    title: 'Outlook for the next two weeks',
    tag: null,
    headline: null,
    points: periods,
    summary: temperature ? unwrap(temperature) : firstProse(prose),
    url: 'https://www.cpc.ncep.noaa.gov/products/predictions/610day/fxus06.html'
  })
}

/**
 * NHC's Tropical Weather Outlook: each disturbance it is watching with its seven-day formation
 * chance, or its one line saying none is expected. The basin is read from the AWIPS id (TWOAT,
 * TWOEP) in the transmission header.
 */
export function tropicalOutlookItem(raw: NwsProductResponse): NewsItem | null {
  const base = meta(raw)
  if (!base) return null
  const pacific = /^TWOEP\s*$/m.test(raw.productText ?? '')
  const list = paragraphs(base.body)
  // Skip the "For the North Atlantic...Caribbean Sea and the Gulf of America:" line.
  const intro = list.findIndex(paragraph => /^For the /i.test(paragraph))
  const body = list.slice(intro + 1)
  const points: string[] = []
  for (const paragraph of body) {
    const name = /^\d+\.\s+(.+?):?\s*$/m.exec(paragraph.split('\n')[0] ?? '')?.[1]
    const chance = /Formation chance through 7 days\.{3}([a-z]+)\.{3}(\d+ percent)/i.exec(unwrap(paragraph))
    if (name && chance) points.push(`${name}: formation chance through 7 days ${chance[1]!.toLowerCase()}, ${chance[2]}`)
  }
  return item(base, {
    kind: 'tropical-outlook',
    agency: 'National Hurricane Center',
    title: `${pacific ? 'Eastern Pacific' : 'Atlantic'} tropical weather outlook`,
    tag: null,
    headline: null,
    points,
    summary: points.length ? null : firstProse(body, 0, 6),
    url: pacific ? 'https://www.nhc.noaa.gov/gtwo.php?basin=epac' : 'https://www.nhc.noaa.gov/gtwo.php?basin=atlc'
  })
}

// --- Full text ---------------------------------------------------------------------------------

/** Product codes this site shows the full text of, with where each lives on the agency's site. */
const PRODUCT_PAGES: Record<string, (office: string | null, body: string) => string> = {
  AFD: office => officeProductUrl(office, 'AFD'),
  HWO: office => officeProductUrl(office, 'HWO'),
  PMD: (_, body) => {
    if (/^PMDSPD|Short Range Forecast Discussion/m.test(body)) return 'https://www.wpc.ncep.noaa.gov/discussions/hpcdiscussions.php?disc=pmdspd'
    if (/^PMDEPD|Extended Forecast Discussion/m.test(body)) return 'https://www.wpc.ncep.noaa.gov/discussions/hpcdiscussions.php?disc=pmdepd'
    return 'https://www.cpc.ncep.noaa.gov/products/predictions/610day/fxus06.html'
  },
  SWO: (_, body) => {
    const number = /Mesoscale Discussion (\d+)/i.exec(body)?.[1]
    if (number) return `https://www.spc.noaa.gov/products/md/md${number.padStart(4, '0')}.html`
    return /Day 2 Convective Outlook/i.test(body)
      ? 'https://www.spc.noaa.gov/products/outlook/day2otlk.html'
      : 'https://www.spc.noaa.gov/products/outlook/day1otlk.html'
  },
  TWO: () => 'https://www.nhc.noaa.gov/gtwo.php'
}

export const NEWS_PRODUCT_CODES = Object.keys(PRODUCT_PAGES)

/** The full text of a product this site features; null for any other product. */
export function normalizeProduct(raw: NwsProductResponse): NewsProduct | null {
  const base = meta(raw)
  const page = raw.productCode ? PRODUCT_PAGES[raw.productCode] : undefined
  if (!base || !raw.productCode || !page) return null
  return {
    id: base.id,
    code: raw.productCode,
    name: raw.productName ?? raw.productCode,
    office: base.office,
    issued: base.issued,
    text: base.body,
    url: page(base.office, base.body)
  }
}
