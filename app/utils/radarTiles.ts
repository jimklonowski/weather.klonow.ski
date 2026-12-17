// Radar tiles with the faintest returns taken out, in the browser.
//
// The radar provider paints every return it measured, down to -32 dBZ: the grey, olive and beige
// speckle around each radar site is insects, birds and ground clutter, not weather. The palette
// gives every value its own color (shared/utils/radar.ts), so a tile pixel's color says exactly
// what it measured, and the ones under the display floor can be made transparent. MapLibre fetches
// these tiles through a protocol of its own, which runs this filter before the tile is drawn.

import { addProtocol } from 'maplibre-gl'
import { clearFaintEchoes } from '#shared/utils/radar'

const PROTOCOL = 'radar-filtered'
let registered = false

/** The tile template, routed through the filter. Only `https://` templates are rewritten. */
export function filteredTileUrl(template: string): string {
  return template.startsWith('https://') ? `${PROTOCOL}://${template.slice('https://'.length)}` : template
}

async function loadTile(url: string, signal: AbortSignal): Promise<ArrayBuffer | ImageBitmap> {
  const response = await fetch(`https://${url.slice(PROTOCOL.length + 3)}`, { signal })
  if (!response.ok) throw new Error(`Radar tile: HTTP ${response.status}`)
  const blob = await response.blob()
  // Without a worker-friendly canvas the tile is shown as it came: speckled, but there.
  if (typeof OffscreenCanvas === 'undefined') return blob.arrayBuffer()

  // No colour management: the pixels have to stay the palette's exact values to be recognised.
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return bitmap
  context.drawImage(bitmap, 0, 0)
  bitmap.close()
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  if (clearFaintEchoes(image.data)) context.putImageData(image, 0, 0)
  return createImageBitmap(canvas)
}

/** Registers the protocol with MapLibre, once per page. */
export function registerRadarProtocol(): void {
  if (registered) return
  registered = true
  addProtocol(PROTOCOL, async (params, abortController) => ({ data: await loadTile(params.url, abortController.signal) }))
}
