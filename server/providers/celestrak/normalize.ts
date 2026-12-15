/**
 * CelesTrak → normalized orbital elements. Pure; no I/O.
 */

import type { OrbitalElements } from '../types'

/**
 * Reads one element set out of CelesTrak's OMM JSON, which is an array even for a single object.
 * Null when there is nothing usable in it.
 */
export function normalizeElements(raw: unknown): OrbitalElements | null {
  const entry: unknown = Array.isArray(raw) ? raw[0] : raw
  if (!entry || typeof entry !== 'object') return null
  const elements = entry as Record<string, unknown>

  // The epoch is UTC but is published without a zone marker.
  const epochText = typeof elements.EPOCH === 'string' ? elements.EPOCH : ''
  const epoch = Date.parse(/[zZ]$/.test(epochText) ? epochText : `${epochText}Z`)
  if (!Number.isFinite(epoch) || elements.MEAN_MOTION === undefined) return null

  return {
    name: typeof elements.OBJECT_NAME === 'string' ? elements.OBJECT_NAME : 'Unknown',
    epoch: new Date(epoch).toISOString(),
    elements
  }
}
