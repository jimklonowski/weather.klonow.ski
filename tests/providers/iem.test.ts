import { describe, expect, it } from 'vitest'
import {
  forecastFrames,
  forecastLeads,
  observedFrame,
  observedFrames,
  parseRunTime,
  scanTimestamp,
  unpinnedForecastFrames
} from '../../server/providers/iem/radar'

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
  const run = new Date('2026-12-17T10:00:00Z')

  it('are pinned to their run and carry the time they show', () => {
    expect(forecastFrames(run, [180, 1080])).toEqual([
      {
        kind: 'forecast',
        time: '2026-12-17T13:00:00.000Z',
        leadMinutes: 180,
        tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F0180-202612171000/{z}/{x}/{y}.png'
      },
      {
        kind: 'forecast',
        time: '2026-12-18T04:00:00.000Z',
        leadMinutes: 1080,
        tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F1080-202612171000/{z}/{x}/{y}.png'
      }
    ])
  })

  it('start at the step in progress, not at times that have passed', () => {
    // The run reached the site three hours after it started: its first 3 hours are history.
    const leads = forecastLeads(run, new Date('2026-12-17T13:07:00Z'))
    expect(leads[0]).toBe(180)
  })

  it('are half-hourly for three hours, then hourly to the end of the run', () => {
    const leads = forecastLeads(run, new Date('2026-12-17T13:07:00Z'))
    expect(leads.slice(0, 7)).toEqual([180, 210, 240, 270, 300, 330, 360])
    expect(leads.slice(7, 10)).toEqual([420, 480, 540])
    expect(leads.at(-1)).toBe(1080)
    expect(new Set(leads).size).toBe(leads.length)
  })

  it('begin at the analysis when the run has only just started', () => {
    expect(forecastLeads(run, new Date('2026-12-17T10:05:00Z'))[0]).toBe(0)
  })

  it('fall back to lead times, with no clock time claimed, when the run is unknown', () => {
    expect(unpinnedForecastFrames([15])).toEqual([
      {
        kind: 'forecast',
        time: null,
        leadMinutes: 15,
        tileUrl: 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/hrrr::REFD-F0015-0/{z}/{x}/{y}.png'
      }
    ])
  })

  it('never share a kind with observed frames', () => {
    const kinds = new Set([...unpinnedForecastFrames(), ...forecastFrames(run, [0, 60])].map(frame => frame.kind))
    expect([...kinds]).toEqual(['forecast'])
    expect(unpinnedForecastFrames().length).toBeGreaterThan(5)
  })
})

describe('HRRR run time', () => {
  const now = new Date('2026-12-17T13:07:00Z')

  it('is read from IEM\'s metadata', () => {
    expect(parseRunTime({ model_init_utc: '2026-12-17T10:00:00Z' }, now)?.toISOString()).toBe('2026-12-17T10:00:00.000Z')
  })

  it('is distrusted when missing, unreadable, in the future or older than the run lasts', () => {
    expect(parseRunTime(null, now)).toBeNull()
    expect(parseRunTime({}, now)).toBeNull()
    expect(parseRunTime({ model_init_utc: 'soon' }, now)).toBeNull()
    expect(parseRunTime({ model_init_utc: '2026-12-17T14:00:00Z' }, now)).toBeNull()
    expect(parseRunTime({ model_init_utc: '2026-12-16T18:00:00Z' }, now)).toBeNull()
  })
})
