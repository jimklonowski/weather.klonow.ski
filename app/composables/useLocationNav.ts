export type LocationSection = 'today' | 'hourly' | 'tenday' | 'radar' | 'news'

const SECTIONS: LocationSection[] = ['today', 'hourly', 'tenday', 'radar', 'news']
/** Sections that make sense without a place: the national view. */
const PLACELESS: LocationSection[] = ['radar', 'news']

/**
 * Which location the navigation should point at: the one in the URL, else the last one viewed.
 */
export function useLocationNav() {
  const route = useRoute()
  const locations = useLocationsStore()

  const routeToken = computed(() => {
    const value = route.params.loc
    return typeof value === 'string' && value ? value : null
  })

  const activeToken = computed(() => routeToken.value ?? locations.lastLocationId ?? null)

  const section = computed<LocationSection | null>(() => {
    const first = route.path.split('/')[1] as LocationSection
    return SECTIONS.includes(first) ? first : null
  })

  function sectionPath(name: LocationSection, token: string | null = activeToken.value): string {
    if (token) return `/${name}/${encodeURI(token)}`
    return PLACELESS.includes(name) ? `/${name}` : '/'
  }

  /** Where choosing a new place should lead: the same section, or Today from elsewhere. */
  function pathForLocation(token: string): string {
    return sectionPath(section.value ?? 'today', token)
  }

  return { routeToken, activeToken, section, sectionPath, pathForLocation }
}
