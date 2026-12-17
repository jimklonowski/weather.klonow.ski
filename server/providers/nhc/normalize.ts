/**
 * National Hurricane Center `CurrentStorms.json` → news items, one per active tropical cyclone.
 * Pure; no I/O.
 */

import type { NewsItem } from '../../../shared/types/weather'

export interface NhcStorm {
  id?: string
  /** Basin and advisory bin, e.g. `AT5`, `EP2`, `CP1`. */
  binNumber?: string
  name?: string
  /** `HU`, `TS`, `TD`, `STS`, `STD`, `PTC`, `PC`… */
  classification?: string
  lastUpdate?: string
  publicAdvisory?: { advNum?: string, issuance?: string, url?: string } | null
}

export interface NhcCurrentStormsResponse {
  activeStorms?: NhcStorm[]
}

const CLASSIFICATIONS: Record<string, string> = {
  HU: 'Hurricane',
  MH: 'Major Hurricane',
  TS: 'Tropical Storm',
  TD: 'Tropical Depression',
  STS: 'Subtropical Storm',
  STD: 'Subtropical Depression',
  PTC: 'Potential Tropical Cyclone',
  PC: 'Post-Tropical Cyclone',
  TY: 'Typhoon'
}

function iso(value: string | undefined): string | null {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

/** Null when the response is not the expected shape (an error page, say), so it is not read as "quiet". */
export function normalizeStorms(raw: NhcCurrentStormsResponse | null | undefined): NewsItem[] | null {
  if (!raw || !Array.isArray(raw.activeStorms)) return null
  const items: NewsItem[] = []
  for (const storm of raw.activeStorms) {
    if (!storm?.id || !storm.name) continue
    const issued = iso(storm.publicAdvisory?.issuance) ?? iso(storm.lastUpdate)
    if (!issued) continue
    const centralPacific = storm.binNumber?.startsWith('CP') ?? false
    const kind = storm.classification ? CLASSIFICATIONS[storm.classification] ?? null : null
    const advisory = storm.publicAdvisory?.advNum
    items.push({
      id: `nhc-${storm.id}-${advisory ?? issued}`,
      kind: 'tropical-storm',
      agency: centralPacific ? 'Central Pacific Hurricane Center' : 'National Hurricane Center',
      title: kind ? `${kind} ${storm.name}` : storm.name,
      tag: kind,
      headline: advisory ? `Public advisory ${advisory}` : null,
      points: [],
      summary: null,
      issued,
      productId: null,
      url: storm.publicAdvisory?.url?.startsWith('https://') ? storm.publicAdvisory.url : 'https://www.nhc.noaa.gov/'
    })
  }
  return items.sort((a, b) => b.issued.localeCompare(a.issued))
}
