import { z } from 'zod'
import type { NewsProduct } from '#shared/types/weather'

/** api.weather.gov product ids are UUIDs (any version: only the 8-4-4-4-12 hex shape is checked). */
const idSchema = z.guid()

/** The full text of a product featured on the news page. */
export default defineEventHandler(async (event): Promise<NewsProduct> => {
  const parsed = idSchema.safeParse(getRouterParam(event, 'id'))
  if (!parsed.success) throw apiError(400, 'Invalid product id.', { code: 'invalid_input', retryable: false })

  try {
    const product = await getNewsProduct(event, parsed.data.toLowerCase())
    if (!product) throw apiError(404, 'No such product.', { code: 'not_found', retryable: false })
    // Issued products never change.
    setCacheHeaders(event, 86400, 86400)
    return product
  }
  catch (error) {
    throw toApiError(error)
  }
})
