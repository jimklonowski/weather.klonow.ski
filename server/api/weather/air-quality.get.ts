import type { AirQuality } from '#shared/types/weather'

export default defineEventHandler(async (event): Promise<AirQuality> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const airQuality = await getAirQuality(event, lat, lon)
    setCacheHeaders(event, 300, CACHE_TTL.airQuality.maxAge)
    return airQuality
  }
  catch (error) {
    throw toApiError(error)
  }
})
