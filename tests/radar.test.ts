import { describe, expect, it } from 'vitest'
import {
  clearFaintEchoes,
  colorOfDbz,
  dbzOfColor,
  HIDDEN_ECHO_COLORS,
  isHiddenEcho,
  legendGradient,
  MIN_DISPLAY_DBZ,
  N0Q_COLORS,
  radarFrameKey
} from '../shared/utils/radar'

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

describe('radar palette (IEM N0Q)', () => {
  it('has one color per half dBZ from -32 to 95', () => {
    expect(N0Q_COLORS).toHaveLength(255)
  })

  it('gives every value its own color, so a pixel can be read back', () => {
    expect(new Set(N0Q_COLORS).size).toBe(N0Q_COLORS.length)
  })

  it('matches IEM\'s lookup table at known values', () => {
    // Rows of https://mesonet.agron.iastate.edu/GIS/rasters.php?rid=2
    expect(dbzOfColor(133, 113, 143)).toBe(-32)
    expect(dbzOfColor(144, 152, 180)).toBe(0)
    expect(dbzOfColor(13, 158, 17)).toBe(27.5)
    expect(dbzOfColor(58, 98, 181)).toBe(95)
    expect(dbzOfColor(1, 2, 3)).toBeNull()
  })

  it('maps values back to the color the tiles use', () => {
    expect(rgb(colorOfDbz(0))).toEqual([144, 152, 180])
    expect(dbzOfColor(...rgb(colorOfDbz(40)))).toBe(40)
    // Between steps: the step at or below.
    expect(colorOfDbz(40.3)).toBe(colorOfDbz(40))
    // Out of range: clamped to the ends.
    expect(colorOfDbz(-99)).toBe(colorOfDbz(-32))
    expect(colorOfDbz(200)).toBe(colorOfDbz(95))
  })
})

describe('faint echo filter', () => {
  it('hides everything under the display floor and nothing at or above it', () => {
    expect(HIDDEN_ECHO_COLORS.size).toBe((MIN_DISPLAY_DBZ + 32) / 0.5)
    expect(isHiddenEcho(...rgb(colorOfDbz(-20)))).toBe(true)
    expect(isHiddenEcho(...rgb(colorOfDbz(MIN_DISPLAY_DBZ - 0.5)))).toBe(true)
    expect(isHiddenEcho(...rgb(colorOfDbz(MIN_DISPLAY_DBZ)))).toBe(false)
    expect(isHiddenEcho(...rgb(colorOfDbz(50)))).toBe(false)
  })

  it('keeps colors that are not in the palette', () => {
    expect(isHiddenEcho(1, 2, 3)).toBe(false)
  })

  it('clears faint pixels in a tile and leaves the rest alone', () => {
    const faint = rgb(colorOfDbz(-10))
    const rain = rgb(colorOfDbz(30))
    const pixels = new Uint8ClampedArray([
      ...faint, 255,
      ...rain, 255,
      0, 0, 0, 0,
      ...faint, 255
    ])
    expect(clearFaintEchoes(pixels)).toBe(2)
    expect([...pixels]).toEqual([
      ...faint, 0,
      ...rain, 255,
      0, 0, 0, 0,
      ...faint, 0
    ])
  })
})

describe('legend', () => {
  it('runs from the display floor through the palette', () => {
    const gradient = legendGradient(5, 75)
    expect(gradient.startsWith(`linear-gradient(to right, ${colorOfDbz(5)} 0.0%`)).toBe(true)
    expect(gradient.endsWith(`${colorOfDbz(75)} 100.0%)`)).toBe(true)
    expect(gradient.match(/#[0-9a-f]{6}/g)).toHaveLength(71)
  })
})

describe('frame keys', () => {
  it('differ for the same lead time from two runs', () => {
    const a = radarFrameKey({ kind: 'forecast', time: null, leadMinutes: 60, tileUrl: 'https://x/hrrr::REFD-F0060-202612171000/{z}/{x}/{y}.png' })
    const b = radarFrameKey({ kind: 'forecast', time: null, leadMinutes: 60, tileUrl: 'https://x/hrrr::REFD-F0060-202612171100/{z}/{x}/{y}.png' })
    expect(a).not.toBe(b)
  })
})
