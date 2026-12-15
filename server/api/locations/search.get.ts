import type { WeatherLocation } from '#shared/types/weather'

/** Place search for the autocomplete: city names and postal codes. */
export default defineEventHandler(async (event): Promise<{ results: WeatherLocation[] }> => {
  const { q } = await validateQuery(event, searchQuerySchema)
  try {
    const results = await searchLocations(event, q)
    setCacheHeaders(event, CACHE_TTL.search.maxAge)
    return { results }
  }
  catch (error) {
    throw toApiError(error)
  }
})
