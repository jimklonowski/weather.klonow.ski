/**
 * Per-IP brake on the JSON API, which proxies third-party services with their own quotas.
 *
 * Uses the Workers Rate Limiting binding `LIMIT_API` declared in wrangler.jsonc. Fails open: with
 * no binding (local dev) or a binding error the request goes through.
 */

interface RateLimitBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>
}

export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/') || event.path.startsWith('/api/_')) return

  const env = (event.context.cloudflare as { env?: { LIMIT_API?: RateLimitBinding } } | undefined)?.env
  const limiter = env?.LIMIT_API
  if (!limiter) return

  // Set by Cloudflare's edge; cannot be spoofed by the client.
  const ip = getHeader(event, 'cf-connecting-ip') ?? 'unknown'
  try {
    const { success } = await limiter.limit({ key: ip })
    if (success) return
  }
  catch {
    return
  }

  setResponseHeader(event, 'Retry-After', 60)
  throw apiError(429, 'Too many requests. Try again in a minute.', { code: 'rate_limited', retryable: true })
})
