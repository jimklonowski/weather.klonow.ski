import type { H3Event } from 'h3'

/**
 * Stale-while-revalidate cache for upstream responses, on Nitro's `cache` storage mount
 * (Workers KV in production, the filesystem in development).
 *
 *   fresh    (age < maxAge)                  → served from cache
 *   stale    (age < maxAge + staleMaxAge)    → served from cache; refreshed in the background
 *   expired                                  → loaded now; a failure is the caller's to handle
 *
 * If a background refresh fails the stale value simply keeps being served, so a short upstream
 * outage only shows as an older "updated" time. Entries are written with a TTL, so the store
 * cleans up after itself.
 */

export interface CacheOptions {
  /** Namespace, e.g. `forecast`. */
  name: string
  key: string
  /** Seconds a value is served without contacting the provider. */
  maxAge: number
  /** Further seconds a value may be served while a refresh runs. */
  staleMaxAge?: number
  /** The request, so background refreshes outlive the response on Workers (`waitUntil`). */
  event?: H3Event
}

interface CacheEntry<T> {
  value: T
  /** Epoch milliseconds. */
  storedAt: number
}

export type CacheState = 'fresh' | 'stale' | 'expired'

/** Workers KV refuses expirations under a minute. */
const MIN_STORAGE_TTL_SECONDS = 60

export function cacheState(storedAt: number, now: number, maxAge: number, staleMaxAge = 0): CacheState {
  const ageSeconds = (now - storedAt) / 1000
  if (ageSeconds < 0 || !Number.isFinite(ageSeconds)) return 'expired'
  if (ageSeconds < maxAge) return 'fresh'
  return ageSeconds < maxAge + staleMaxAge ? 'stale' : 'expired'
}

/** Concurrent requests for the same key share one upstream call (per isolate). */
const inFlight = new Map<string, Promise<unknown>>()

export async function cached<T>(options: CacheOptions, loader: () => Promise<T>): Promise<T> {
  const storage = useStorage('cache')
  const storageKey = `wx:${options.name}:${options.key}`
  const staleMaxAge = options.staleMaxAge ?? 0

  let entry: CacheEntry<T> | null = null
  try {
    entry = await storage.getItem(storageKey) as CacheEntry<T> | null
  }
  catch (error) {
    console.warn(`[cache] read failed for ${options.name}:`, (error as Error).message)
  }

  const valid = entry && typeof entry === 'object' && 'storedAt' in entry
  const state = valid ? cacheState(entry!.storedAt, Date.now(), options.maxAge, staleMaxAge) : 'expired'
  if (valid && state === 'fresh') return entry!.value

  const refresh = (): Promise<T> => {
    const pending = inFlight.get(storageKey) as Promise<T> | undefined
    if (pending) return pending
    const promise = (async () => {
      const value = await loader()
      try {
        await storage.setItem(storageKey, { value, storedAt: Date.now() } as never, {
          ttl: Math.max(MIN_STORAGE_TTL_SECONDS, options.maxAge + staleMaxAge)
        })
      }
      catch (error) {
        console.warn(`[cache] write failed for ${options.name}:`, (error as Error).message)
      }
      return value
    })().finally(() => inFlight.delete(storageKey))
    inFlight.set(storageKey, promise)
    return promise
  }

  if (valid && state === 'stale') {
    const background = refresh().catch((error: Error) => {
      console.warn(`[cache] ${options.name} refresh failed; serving stale:`, error.message)
    })
    options.event?.waitUntil(background)
    return entry!.value
  }

  return refresh()
}
