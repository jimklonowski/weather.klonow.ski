import { describe, expect, it } from 'vitest'
import { forecastFrames, observedFrame, observedFrames, scanTimestamp } from '../../server/providers/iem/radar'

describe('observed radar frames', () => {
  it('addresses a scan by its UTC timestamp', () => {
    expect(scanTimestamp(new Date('2026-12-14T17:40:00Z'))).toBe('202612141740')
    expect(scanTimestamp(new Date('2026-01-02T03:05:00Z'))).toBe('202601020305')
  })

  it('builds a tile template for a scan', () => {
    expect(observedFrame(new Date('2026-12-14T17:40:00Z'))).toEqual({
      kind: 'observed',
      time: '2026-12-14T17:40:00.000Z',
      leadMinutes: null,
      tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/ridge::USCOMP-N0Q-202612141740/{z}/{x}/{y}.png'
    })
  })

  it('orders scans oldest first and skips unreadable entries', () => {
    const frames = observedFrames([
      { ts: '2026-12-14T17:45Z' },
      { ts: 'garbage' },
      {},
      { ts: '2026-12-14T17:35Z' },
      { ts: '2026-12-14T17:40Z' }
    ])
    expect(frames.map(frame => frame.time)).toEqual([
      '2026-12-14T17:35:00.000Z',
      '2026-12-14T17:40:00.000Z',
      '2026-12-14T17:45:00.000Z'
    ])
  })

  it('keeps only the most recent hour', () => {
    const start = Date.parse('2026-12-14T15:00:00Z')
    const scans = Array.from({ length: 30 }, (_, index) => ({ ts: new Date(start + index * 5 * 60000).toISOString() }))
    const frames = observedFrames(scans)
    expect(frames).toHaveLength(13)
    expect(frames[0]?.time).toBe('2026-12-14T16:25:00.000Z')
    expect(frames[12]?.time).toBe('2026-12-14T17:25:00.000Z')
  })

  it('answers an empty list when the provider lists nothing', () => {
    expect(observedFrames(undefined)).toEqual([])
    expect(observedFrames([])).toEqual([])
  })
})

describe('forecast radar frames', () => {
  it('are simulations addressed by lead time, with no clock time claimed', () => {
    expect(forecastFrames([15, 720])).toEqual([
      {
        kind: 'forecast',
        time: null,
        leadMinutes: 15,
        tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F0015-0/{z}/{x}/{y}.png'
      },
      {
        kind: 'forecast',
        time: null,
        leadMinutes: 720,
        tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F0720-0/{z}/{x}/{y}.png'
      }
    ])
  })

  it('never share a kind with observed frames', () => {
    const kinds = new Set(forecastFrames().map(frame => frame.kind))
    expect([...kinds]).toEqual(['forecast'])
    expect(forecastFrames().length).toBeGreaterThan(5)
  })
})
