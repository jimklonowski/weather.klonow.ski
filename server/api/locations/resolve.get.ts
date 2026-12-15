import type { WeatherLocation } from '#shared/types/weather'

/** Resolves a location URL token (`…-g4887398` or `41.85,-87.65`) to a location. */
export default defineEventHandler(async (event): Promise<WeatherLocation> => {
  const { loc } = await validateQuery(event, locationTokenQuerySchema)
  let location: WeatherLocation | null
  try {
    location = await resolveLocation(event, loc)
  }
  catch (error) {
    throw toApiError(error)
  }
  if (!location) {
    throw apiError(404, 'That location could not be found.', { code: 'not_found', retryable: false })
  }
  setCacheHeaders(event, 3600)
  return location
})
