import { describe, expect, it } from 'vitest'
import { cacheState } from '../server/utils/cache'

describe('cacheState', () => {
  const storedAt = Date.parse('2026-12-14T20:00:00Z')
  const after = (seconds: number) => storedAt + seconds * 1000

  it('is fresh until maxAge', () => {
    expect(cacheState(storedAt, after(0), 600, 7200)).toBe('fresh')
    expect(cacheState(storedAt, after(599), 600, 7200)).toBe('fresh')
  })

  it('is stale between maxAge and maxAge + staleMaxAge', () => {
    expect(cacheState(storedAt, after(600), 600, 7200)).toBe('stale')
    expect(cacheState(storedAt, after(7799), 600, 7200)).toBe('stale')
  })

  it('expires after that', () => {
    expect(cacheState(storedAt, after(7800), 600, 7200)).toBe('expired')
  })

  it('has no stale window unless one is given', () => {
    expect(cacheState(storedAt, after(600), 600)).toBe('expired')
  })

  it('distrusts entries stamped in the future or with a bad time', () => {
    expect(cacheState(storedAt, after(-5), 600, 7200)).toBe('expired')
    expect(cacheState(Number.NaN, after(0), 600, 7200)).toBe('expired')
  })
})
