import type { Forecast } from '#shared/types/weather'

/** Model forecast for a point: current step, hourly and daily, in metric units and UTC. */
export default defineEventHandler(async (event): Promise<Forecast> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const forecast = await getForecast(event, lat, lon)
    setCacheHeaders(event, 60, CACHE_TTL.forecast.maxAge)
    return forecast
  }
  catch (error) {
    throw toApiError(error)
  }
})
