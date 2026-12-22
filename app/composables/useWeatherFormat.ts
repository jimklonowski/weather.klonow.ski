import {
  compassDirection,
  formatDistance,
  formatPercent,
  formatPrecipitation,
  formatPressure,
  formatRainAndSnow,
  formatSnowfall,
  formatTemperature,
  formatWindSpeed,
  WIND_UNIT_LABELS,
  PRESSURE_UNIT_LABELS,
  PRECIPITATION_UNIT_LABELS,
  SNOWFALL_UNIT_LABELS,
  DISTANCE_UNIT_LABELS,
  convertTemperature,
  convertWind,
  roundTo
} from '#shared/utils/units'
import { formatDateTime, formatHour, formatTime } from '#shared/utils/time'

type Value = number | null | undefined

/**
 * Formatters bound to the visitor's unit and clock preferences. Inputs are wire units
 * (°C, km/h, hPa, mm, cm, m) and ISO timestamps; time zone is always the location's.
 */
export function useWeatherFormat() {
  const settings = useSettingsStore()

  return {
    units: computed(() => settings.units),
    clock: computed(() => settings.clock),
    labels: computed(() => ({
      temperature: settings.units.temperature === 'f' ? '°F' : '°C',
      wind: WIND_UNIT_LABELS[settings.units.wind],
      pressure: PRESSURE_UNIT_LABELS[settings.units.pressure],
      precipitation: PRECIPITATION_UNIT_LABELS[settings.units.precipitation],
      snowfall: SNOWFALL_UNIT_LABELS[settings.units.precipitation],
      distance: DISTANCE_UNIT_LABELS[settings.units.distance]
    })),

    temperature: (celsius: Value) => formatTemperature(celsius, settings.units.temperature),
    /** Rounded number in the display unit, for charts. */
    temperatureValue: (celsius: number) => roundTo(convertTemperature(celsius, settings.units.temperature)),
    wind: (kmh: Value, withUnit = true) => formatWindSpeed(kmh, settings.units.wind, withUnit),
    windValue: (kmh: number) => roundTo(convertWind(kmh, settings.units.wind)),
    direction: (degrees: Value) => compassDirection(degrees),
    pressure: (hpa: Value, withUnit = true) => formatPressure(hpa, settings.units.pressure, withUnit),
    precipitation: (mm: Value, withUnit = true) => formatPrecipitation(mm, settings.units.precipitation, withUnit),
    snowfall: (cm: Value, withUnit = true) => formatSnowfall(cm, settings.units.precipitation, withUnit),
    /** Rain (mm) and snow depth (cm) as one phrase, each named when both fell. */
    rainAndSnow: (mm: Value, cm: Value) => formatRainAndSnow(mm, cm, settings.units.precipitation),
    distance: (metres: Value, withUnit = true) => formatDistance(metres, settings.units.distance, withUnit),
    percent: (value: Value) => formatPercent(value),

    time: (iso: string | number, timeZone: string) => formatTime(iso, timeZone, settings.clock),
    hour: (iso: string | number, timeZone: string) => formatHour(iso, timeZone, settings.clock),
    dateTime: (iso: string | number, timeZone: string) => formatDateTime(iso, timeZone, settings.clock)
  }
}
