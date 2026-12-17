/**
 * The radar imagery's color key, and what the map does with it.
 *
 * Both radar modes come from the Iowa Environmental Mesonet as PNG tiles painted with one 8-bit
 * palette, "N0Q": 255 colors for reflectivity from -32 to 95 dBZ in steps of 0.5 dBZ (index 0 is
 * "no data" and transparent). Observed NEXRAD composites and HRRR simulated reflectivity use the
 * same palette, so one key serves both.
 *
 * Every color is used for exactly one value, so a pixel's color *is* its reflectivity: the map
 * can drop the faintest returns tile by tile (`isHiddenEcho`), and the legend can be drawn from
 * the same table the tiles were, so it cannot disagree with them.
 *
 * Source: the lookup table for `composite_n0q` at https://mesonet.agron.iastate.edu/GIS/rasters.php?rid=2
 * (checked December 2026). These are the one set of literal colors in the app: they describe
 * pixels that arrive in exactly these colors whatever the theme.
 */

import type { RadarFrame } from '../types/weather'

/** Reflectivity of the palette's first color, dBZ. */
export const N0Q_MIN_DBZ = -32
/** dBZ between neighbouring palette colors. */
export const N0Q_STEP_DBZ = 0.5

/**
 * Below this the map shows nothing. Clear-air returns (insects, birds, dust, ground clutter close
 * to each radar) sit under it, and scatter speckles around every site; precipitation reaching the
 * ground sits above it. It is the floor of the National Weather Service's own reflectivity scale.
 */
export const MIN_DISPLAY_DBZ = 5

/** The legend's span: from the display floor to where hail cores top out. */
export const LEGEND_MAX_DBZ = 75

// 255 colors as rrggbb, from -32 dBZ upward.
const N0Q_HEX = ''
  + '85718f85728f86738d87758b87768b887789897987897a878a7b858b7d848b7e848c7f828d81808d82808e837e8f847c'
  + '8f857c90877b918879918979928b77938d759691539894579b975b9d9a60a09d64a3a068a5a36da8a671aaa976adac7a'
  + 'b0af7eb2b283b7b88cbabb90bdbe94bfc199c2c49dc4c7a2c7caa6cacdaaccd0afd2d4b4cfd2b4c9ccb4c6c9b4c3c7b4'
  + 'c0c4b4bdc1b4b9beb4b6bbb4b3b9b4b0b6b4adb3b4aab0b4a4abb4a0a8b49da5b49aa2b497a0b4949db4919ab4949bb5'
  + '9098b48c95b38892b2808cb07c89af7886ae7483ac7080ab6c7daa6779a96376a85f73a75b70a6576da44f67a24b64a1'
  + '4761a0435e9f415b9e4361a24568a6486faa4a76ae4d7db24f84b6518bbb5699c3599fc75ba6cb5eadcf60b4d462bbd8'
  + '65c2dc67c9e06ad0e46fd6e868d6d759d6b352d6a24bd69043d67e3cd66d35d65b11d51811d11710cd1710c81610c416'
  + '0fbc150fb7140eb3140eaf130eab130da6120da2120d9e110c99110c95100c91100b880f0b840e0a800e0a7c0d0a770d'
  + '09730c096f0c096b0b08660b08620a095e09327308467d085b88076f9207849d0698a806adb205c1bd05d6c704ead204'
  + 'ffe200ffd800ffd300ffce00ffc900ffc400ffc000ffbb00ffb600ffb100ffac00ffa700ffa200ff9900ff9400ff8f00'
  + 'ff8a00ff8500ff8000ff0000f80000f10000ea0000e30000d50000cd0000c60000bf0000b80000b10000aa0000a30000'
  + '9b00009400008d00007f0000780000710000fffffffff5ffffeaffffdfffffd4ffffc9ffffbeffffb3ffff9dffff92ff'
  + 'ff75fffc6bfdf960faf656f7f34bf4f040f1ed36efea2bece720e9e10be3b200ffac00fca400f79b00f49300ef8800ea'
  + '8300e87900e27200dd6900db05ecf005ebf005eaf005dde005dce005dbe005cdd005ccd004bdc004bcc004bbc004aeb0'
  + '04adb0049ea0049da0049ca0038e90038d90038c90037e80037d80036f70036e70036d70025f60025e60024f50024e50'
  + '024d50023f40023e40023d40013030012f30012020011f20011e203a67b53a66b53a65b53a64b53a63b53a62b5'

/** The palette as packed 0xRRGGBB integers, index 0 = `N0Q_MIN_DBZ`. */
export const N0Q_COLORS: readonly number[] = Array.from(
  { length: N0Q_HEX.length / 6 },
  (_, index) => Number.parseInt(N0Q_HEX.slice(index * 6, index * 6 + 6), 16)
)

const DBZ_BY_COLOR = new Map(N0Q_COLORS.map((color, index) => [color, N0Q_MIN_DBZ + index * N0Q_STEP_DBZ]))

/** Reflectivity a tile pixel stands for; null for a color outside the palette. */
export function dbzOfColor(red: number, green: number, blue: number): number | null {
  return DBZ_BY_COLOR.get((red << 16) | (green << 8) | blue) ?? null
}

/** The color the tiles paint a reflectivity in, as `#rrggbb` (the nearest step at or below it). */
export function colorOfDbz(dbz: number): string {
  const index = Math.min(N0Q_COLORS.length - 1, Math.max(0, Math.floor((dbz - N0Q_MIN_DBZ) / N0Q_STEP_DBZ)))
  return `#${N0Q_COLORS[index]!.toString(16).padStart(6, '0')}`
}

/**
 * Packed colors of the returns the map leaves out: everything under `MIN_DISPLAY_DBZ`. Colors
 * outside the palette are kept, so an unexpected tile is shown as it came rather than blanked.
 */
export const HIDDEN_ECHO_COLORS: ReadonlySet<number> = new Set(
  N0Q_COLORS.filter((_, index) => N0Q_MIN_DBZ + index * N0Q_STEP_DBZ < MIN_DISPLAY_DBZ)
)

export function isHiddenEcho(red: number, green: number, blue: number): boolean {
  return HIDDEN_ECHO_COLORS.has((red << 16) | (green << 8) | blue)
}

/** Makes every RGBA pixel under the display floor transparent; answers how many it cleared. */
export function clearFaintEchoes(pixels: Uint8ClampedArray): number {
  let cleared = 0
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] === 0) continue
    if (isHiddenEcho(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!)) {
      pixels[i + 3] = 0
      cleared++
    }
  }
  return cleared
}

/** A CSS gradient of the palette from `from` to `to` dBZ, one stop per dBZ. */
export function legendGradient(from = MIN_DISPLAY_DBZ, to = LEGEND_MAX_DBZ): string {
  const stops: string[] = []
  for (let dbz = from; dbz <= to; dbz++) {
    stops.push(`${colorOfDbz(dbz)} ${(((dbz - from) / (to - from)) * 100).toFixed(1)}%`)
  }
  return `linear-gradient(to right, ${stops.join(', ')})`
}

/** One id per frame, for map layers and for tracking which frames have loaded. */
export function radarFrameKey(frame: RadarFrame): string {
  return `radar:${frame.tileUrl}`
}
