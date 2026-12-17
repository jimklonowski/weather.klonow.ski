import type { NationalNews } from '#shared/types/weather'

/** Discussions and outlooks from NOAA's national centers, newest first. */
export default defineEventHandler(async (event): Promise<NationalNews> => {
  try {
    const news = await getNationalNews(event)
    setCacheHeaders(event, 120, CACHE_TTL.nationalNews.maxAge)
    return news
  }
  catch (error) {
    throw toApiError(error)
  }
})
