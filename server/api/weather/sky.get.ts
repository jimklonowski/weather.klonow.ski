import type { SkyResult } from '#shared/types/weather'

/** Eclipses, the full moon, meteor showers, planet pairings, aurora and space-station passes for a point. */
export default defineEventHandler(async (event): Promise<SkyResult> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const sky = await getSky(event, lat, lon)
    setCacheHeaders(event, 300, CACHE_TTL.sky.maxAge)
    return sky
  }
  catch (error) {
    throw toApiError(error)
  }
})
