import type { TropicalProvider } from '../types'
import { fetchUpstream, UpstreamError } from '../../utils/upstream'
import { normalizeStorms } from './normalize'
import type { NhcCurrentStormsResponse } from './normalize'

const PROVIDER = 'nhc'

export const nhcTropical: TropicalProvider = {
  async getActiveStorms() {
    const raw = await fetchUpstream<NhcCurrentStormsResponse>('https://www.nhc.noaa.gov/CurrentStorms.json', { provider: PROVIDER })
    const storms = normalizeStorms(raw)
    if (!storms) throw new UpstreamError(PROVIDER, 'unavailable', null, `${PROVIDER}: unexpected response`)
    return storms
  }
}
