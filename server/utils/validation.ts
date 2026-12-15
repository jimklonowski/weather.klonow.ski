import type { H3Event } from 'h3'
import { z } from 'zod'

export const coordinatesQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180)
})

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100)
})

export const locationTokenQuerySchema = z.object({
  loc: z.string().trim().min(1).max(200)
})

/** Validates the query string against a schema; responds 400 in the API's error shape. */
export async function validateQuery<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.infer<T>> {
  const result = schema.safeParse(getQuery(event))
  if (!result.success) {
    const issue = result.error.issues[0]
    const where = issue?.path.join('.') || 'query'
    throw apiError(400, `Invalid ${where}: ${issue?.message ?? 'bad value'}`, { code: 'invalid_input', retryable: false })
  }
  return result.data
}

/** Sets shared-cache headers matching how long the payload stays fresh. */
export function setCacheHeaders(event: H3Event, maxAgeSeconds: number, staleSeconds = maxAgeSeconds): void {
  setResponseHeader(event, 'Cache-Control', `public, max-age=${maxAgeSeconds}, stale-while-revalidate=${staleSeconds}`)
}
