import type { LocalNews } from '#shared/types/weather'

/**
 * The forecast office's own discussion and outlook for a point. An optional layer: when the
 * provider fails this still answers 200 with `status: 'unavailable'`, so the national news stands.
 */
export default defineEventHandler(async (event): Promise<LocalNews> => {
  const { lat, lon } = await validateQuery(event, coordinatesQuerySchema)
  try {
    const news = await getLocalNews(event, lat, lon)
    setCacheHeaders(event, 300, CACHE_TTL.localNews.maxAge)
    return news
  }
  catch (error) {
    console.warn('[news] local unavailable:', (error as Error).message)
    return { supported: true, status: 'unavailable', office: null, officeName: null, items: [], fetchedAt: new Date().toISOString() }
  }
})
