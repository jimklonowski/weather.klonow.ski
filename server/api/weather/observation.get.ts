import type { ObservationResult } from '#shared/types/weather'

/**
 * Latest nearby station report, where one exists. An optional layer: failures answer 200 with
 * `status: 'unavailable'` and the page falls back to model output.
 */
export default defineEventHandler(async (event): Promise<ObservationResult> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const result = await getObservation(event, lat, lon)
    setCacheHeaders(event, 60, CACHE_TTL.observation.maxAge)
    return result
  }
  catch (error) {
    console.warn('[observation] unavailable:', (error as Error).message)
    return { supported: true, status: 'unavailable', observation: null, fetchedAt: new Date().toISOString() }
  }
})
