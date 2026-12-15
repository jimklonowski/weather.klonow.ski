import type { H3Error } from 'h3'
import type { ApiErrorData } from '#shared/types/weather'

export type UpstreamFailure = 'timeout' | 'unavailable' | 'rejected'

/** A failed call to a third-party API, classified so callers can decide what it means. */
export class UpstreamError extends Error {
  constructor(
    readonly provider: string,
    /** `rejected` = the provider answered 4xx: our request was the problem, retrying will not help. */
    readonly failure: UpstreamFailure,
    readonly status: number | null,
    message: string
  ) {
    super(message)
    this.name = 'UpstreamError'
  }
}

interface UpstreamOptions {
  provider: string
  query?: Record<string, string | number | boolean | undefined>
  headers?: Record<string, string>
  timeoutMs?: number
}

/**
 * GET a JSON document from an upstream API with a timeout, one retry on transient failures and
 * the configured User-Agent. Throws `UpstreamError`.
 */
export async function fetchUpstream<T>(url: string, options: UpstreamOptions): Promise<T> {
  const { upstreamUserAgent } = useRuntimeConfig()
  try {
    return await $fetch<T>(url, {
      query: options.query,
      headers: { 'User-Agent': upstreamUserAgent, 'Accept': 'application/json', ...options.headers },
      timeout: options.timeoutMs ?? 8000,
      retry: 1,
      retryDelay: 250,
      retryStatusCodes: [408, 425, 429, 500, 502, 503, 504]
    })
  }
  catch (error) {
    throw classify(options.provider, error)
  }
}

function classify(provider: string, error: unknown): UpstreamError {
  const e = error as { status?: number, statusCode?: number, name?: string, cause?: { name?: string }, message?: string }
  const status = e.status ?? e.statusCode ?? null
  const name = e.cause?.name ?? e.name ?? ''
  const message = `${provider}: ${e.message ?? 'request failed'}`
  if (name === 'TimeoutError' || name === 'AbortError' || status === 408 || status === 504) {
    return new UpstreamError(provider, 'timeout', status, message)
  }
  if (status !== null && status >= 400 && status < 500 && status !== 429) {
    return new UpstreamError(provider, 'rejected', status, message)
  }
  return new UpstreamError(provider, 'unavailable', status, message)
}

export function apiError(statusCode: number, statusMessage: string, data: ApiErrorData): H3Error {
  return createError({ statusCode, statusMessage, data }) as H3Error
}

/** Converts anything thrown inside a route into the API's error shape. */
export function toApiError(error: unknown): H3Error {
  if (error instanceof UpstreamError) {
    if (error.failure === 'timeout') {
      return apiError(504, 'The weather provider took too long to respond.', { code: 'upstream_timeout', retryable: true })
    }
    return apiError(502, 'The weather provider is unavailable right now.', { code: 'upstream_unavailable', retryable: true })
  }
  if (isError(error)) return error as H3Error
  console.error('[api] unexpected error', error)
  return apiError(500, 'Something went wrong.', { code: 'internal', retryable: true })
}
