import type { SpaceWeatherProvider } from '../types'
import { fetchUpstream } from '../../utils/upstream'
import { normalizeKpForecast, normalizeSpaceWeatherAlerts } from './normalize'
import type { SwpcKpResponse } from './normalize'

const PROVIDER = 'swpc'
const BASE = 'https://services.swpc.noaa.gov'

export const swpcSpaceWeather: SpaceWeatherProvider = {
  async getKpForecast() {
    const raw = await fetchUpstream<SwpcKpResponse>(`${BASE}/products/noaa-planetary-k-index-forecast.json`, { provider: PROVIDER })
    return normalizeKpForecast(raw)
  },

  async getAlerts(now) {
    const raw = await fetchUpstream<unknown>(`${BASE}/products/alerts.json`, { provider: PROVIDER })
    return normalizeSpaceWeatherAlerts(raw, now)
  }
}
