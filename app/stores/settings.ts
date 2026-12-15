import { defineStore } from 'pinia'
import type { ClockFormat, UnitPreferences } from '#shared/utils/units'
import { METRIC_UNITS, US_UNITS } from '#shared/utils/units'

interface StoredSettings {
  units: UnitPreferences
  clock: ClockFormat
}

const UNIT_OPTIONS: { [K in keyof UnitPreferences]: readonly UnitPreferences[K][] } = {
  temperature: ['f', 'c'],
  wind: ['mph', 'kmh', 'ms', 'kn'],
  pressure: ['inhg', 'hpa'],
  precipitation: ['in', 'mm'],
  distance: ['mi', 'km']
}

/** Fills gaps and discards unknown values, so an old or hand-edited cookie cannot break rendering. */
function sanitize(stored: Partial<StoredSettings> | null | undefined, fallback: StoredSettings): StoredSettings {
  const units = { ...fallback.units }
  for (const key of Object.keys(UNIT_OPTIONS) as (keyof UnitPreferences)[]) {
    const value = stored?.units?.[key]
    if (value && (UNIT_OPTIONS[key] as readonly string[]).includes(value)) {
      (units as Record<string, string>)[key] = value
    }
  }
  const clock = stored?.clock === '24h' || stored?.clock === '12h' ? stored.clock : fallback.clock
  return { units, clock }
}

/**
 * Display preferences. Kept in a first-party cookie rather than localStorage because they change
 * the server-rendered HTML: the server must know them to render the right units.
 */
export const useSettingsStore = defineStore('settings', () => {
  // First visit: guess from the browser language. Only US English defaults to US units.
  const language = import.meta.server
    ? useRequestHeaders(['accept-language'])['accept-language'] ?? ''
    : navigator.language
  const prefersUs = !language || /^en-US\b/i.test(language.trim())
  const defaults: StoredSettings = prefersUs
    ? { units: US_UNITS, clock: '12h' }
    : { units: METRIC_UNITS, clock: '24h' }

  const cookie = useCookie<Partial<StoredSettings> | null>('wx-settings', {
    default: () => defaults,
    maxAge: 60 * 60 * 24 * 365,
    sameSite: 'lax',
    path: '/'
  })

  const settings = computed(() => sanitize(cookie.value, defaults))
  const units = computed(() => settings.value.units)
  const clock = computed(() => settings.value.clock)

  const preset = computed<'us' | 'metric' | 'custom'>(() => {
    const same = (a: UnitPreferences, b: UnitPreferences) =>
      (Object.keys(a) as (keyof UnitPreferences)[]).every(key => a[key] === b[key])
    if (same(units.value, US_UNITS)) return 'us'
    if (same(units.value, METRIC_UNITS)) return 'metric'
    return 'custom'
  })

  function setUnit<K extends keyof UnitPreferences>(key: K, value: UnitPreferences[K]) {
    cookie.value = { ...settings.value, units: { ...units.value, [key]: value } }
  }

  function applyPreset(name: 'us' | 'metric') {
    cookie.value = { ...settings.value, units: name === 'us' ? { ...US_UNITS } : { ...METRIC_UNITS } }
  }

  function setClock(value: ClockFormat) {
    cookie.value = { ...settings.value, clock: value }
  }

  return { units, clock, preset, setUnit, applyPreset, setClock }
})
