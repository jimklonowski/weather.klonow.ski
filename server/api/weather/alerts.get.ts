import type { AlertsResult } from '#shared/types/weather'
import { SOURCES } from '../../providers/sources'

/**
 * Official alerts for a point. An optional layer: when the provider fails this still answers 200
 * with `status: 'unavailable'`, so the page can say so without losing the forecast.
 */
export default defineEventHandler(async (event): Promise<AlertsResult> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const result = await getAlerts(event, lat, lon)
    setCacheHeaders(event, 60, CACHE_TTL.alerts.maxAge)
    return result
  }
  catch (error) {
    console.warn('[alerts] unavailable:', (error as Error).message)
    return { supported: true, status: 'unavailable', alerts: [], source: SOURCES.nws, fetchedAt: new Date().toISOString() }
  }
})
