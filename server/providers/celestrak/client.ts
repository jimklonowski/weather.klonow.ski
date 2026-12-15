import type { OrbitProvider } from '../types'
import { fetchUpstream, UpstreamError } from '../../utils/upstream'
import { normalizeElements } from './normalize'

const PROVIDER = 'celestrak'
const BASE = 'https://celestrak.org'
/** NORAD catalogue number of the International Space Station (Zarya module). */
const SPACE_STATION = 25544

export const celestrakOrbits: OrbitProvider = {
  async getSpaceStation() {
    const raw = await fetchUpstream<unknown>(`${BASE}/NORAD/elements/gp.php`, {
      provider: PROVIDER,
      query: { CATNR: SPACE_STATION, FORMAT: 'JSON' }
    })
    const elements = normalizeElements(raw)
    if (!elements) throw new UpstreamError(PROVIDER, 'unavailable', null, `${PROVIDER}: no usable element set`)
    return elements
  }
}
