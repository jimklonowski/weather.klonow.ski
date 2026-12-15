import { defineStore, skipHydrate } from 'pinia'
import { useLocalStorage } from '@vueuse/core'
import type { WeatherLocation } from '#shared/types/weather'

const MAX_RECENTS = 6
const MAX_FAVORITES = 20

/**
 * Favorites and recently viewed places. Stored in localStorage: nothing is sent to the server
 * and no account is involved. The last viewed place also goes in a cookie so `/` can redirect
 * to it during server rendering.
 */
export const useLocationsStore = defineStore('locations', () => {
  // `initOnMounted` keeps the first client render identical to the server's (empty lists).
  const favorites = useLocalStorage<WeatherLocation[]>('wx-favorites', [], { initOnMounted: true })
  const recents = useLocalStorage<WeatherLocation[]>('wx-recents', [], { initOnMounted: true })

  const lastLocationId = useCookie<string | null>('wx-last', {
    default: () => null,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/'
  })

  function isFavorite(id: string): boolean {
    return favorites.value.some(location => location.id === id)
  }

  function toggleFavorite(location: WeatherLocation): boolean {
    if (isFavorite(location.id)) {
      favorites.value = favorites.value.filter(item => item.id !== location.id)
      return false
    }
    favorites.value = [{ ...location }, ...favorites.value].slice(0, MAX_FAVORITES)
    return true
  }

  function removeFavorite(id: string) {
    favorites.value = favorites.value.filter(item => item.id !== id)
  }

  /** Records a page view of a location. */
  function visit(location: WeatherLocation) {
    lastLocationId.value = location.id
    if (import.meta.client) {
      recents.value = [{ ...location }, ...recents.value.filter(item => item.id !== location.id)].slice(0, MAX_RECENTS)
    }
  }

  function clearRecents() {
    recents.value = []
  }

  return {
    // skipHydrate: these come from the browser, never from the server payload.
    favorites: skipHydrate(favorites),
    recents: skipHydrate(recents),
    lastLocationId,
    isFavorite,
    toggleFavorite,
    removeFavorite,
    visit,
    clearRecents
  }
})
