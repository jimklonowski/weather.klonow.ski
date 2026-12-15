import { coordinatesToken, roundCoordinate } from '#shared/utils/location'

/**
 * "Use my location": asks the browser for a position and opens the forecast for it. The position
 * is rounded to about 1 km before it goes anywhere, including the URL.
 */
export function useGeolocate() {
  const toast = useToast()
  const { pathForLocation } = useLocationNav()
  const locating = ref(false)

  function locate() {
    if (!('geolocation' in navigator)) {
      toast.add({ title: 'Location is not available in this browser', color: 'warning', icon: 'i-lucide-map-pin-off' })
      return
    }
    locating.value = true
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        locating.value = false
        const token = coordinatesToken(roundCoordinate(coords.latitude, 2), roundCoordinate(coords.longitude, 2))
        await navigateTo(pathForLocation(token))
      },
      (error) => {
        locating.value = false
        toast.add({
          title: error.code === error.PERMISSION_DENIED ? 'Location permission was denied' : 'Could not determine your location',
          description: 'Search for a place instead.',
          color: 'warning',
          icon: 'i-lucide-map-pin-off'
        })
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 5 * 60_000 }
    )
  }

  return { locating, locate }
}
