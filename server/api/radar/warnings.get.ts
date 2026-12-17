import type { RadarWarningsResult } from '#shared/types/weather'
import { SOURCES } from '../../providers/sources'

/**
 * Active storm-based warnings nationwide, with their outlines, for the radar map. An optional
 * layer: when the provider fails this still answers 200 with `status: 'unavailable'`, so the map
 * can say so and keep the radar.
 */
export default defineEventHandler(async (event): Promise<RadarWarningsResult> => {
  try {
    const result = await getRadarWarnings(event)
    setCacheHeaders(event, 60, CACHE_TTL.warnings.maxAge)
    return result
  }
  catch (error) {
    console.warn('[warnings] unavailable:', (error as Error).message)
    return { status: 'unavailable', warnings: [], source: SOURCES.nws, fetchedAt: new Date().toISOString() }
  }
})
