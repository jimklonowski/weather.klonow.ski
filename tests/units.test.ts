import { describe, expect, it } from 'vitest'
import {
  METRIC_UNITS,
  US_UNITS,
  celsiusToFahrenheit,
  cmToInches,
  compassDirection,
  convertTemperatureDelta,
  convertWind,
  defaultUnitsForCountry,
  fahrenheitToCelsius,
  formatConcentration,
  formatDistance,
  formatDuration,
  formatPercent,
  formatPrecipitation,
  formatPressure,
  formatRainAndSnow,
  formatSnowfall,
  formatTemperature,
  formatWindSpeed,
  hpaToInHg,
  kmhToKnots,
  kmhToMph,
  kmhToMs,
  metresToMiles,
  mmToInches,
  msToKmh,
  paToHpa,
  roundTo,
  usAqiCategory,
  uvCategory
} from '../shared/utils/units'

describe('conversions', () => {
  it('converts temperature', () => {
    expect(celsiusToFahrenheit(0)).toBe(32)
    expect(celsiusToFahrenheit(100)).toBe(212)
    expect(celsiusToFahrenheit(-40)).toBe(-40)
    expect(fahrenheitToCelsius(212)).toBe(100)
  })

  it('converts a temperature difference without the 32° offset', () => {
    expect(convertTemperatureDelta(10, 'f')).toBe(18)
    expect(convertTemperatureDelta(10, 'c')).toBe(10)
  })

  it('converts wind speed', () => {
    expect(kmhToMph(16.09344)).toBeCloseTo(10, 6)
    expect(kmhToMs(36)).toBeCloseTo(10, 6)
    expect(kmhToKnots(18.52)).toBeCloseTo(10, 6)
    expect(msToKmh(10)).toBeCloseTo(36, 6)
    expect(convertWind(50, 'kmh')).toBe(50)
  })

  it('converts pressure, precipitation and distance', () => {
    expect(hpaToInHg(1013.25)).toBeCloseTo(29.92, 2)
    expect(paToHpa(101325)).toBe(1013.25)
    expect(mmToInches(25.4)).toBeCloseTo(1, 6)
    expect(cmToInches(2.54)).toBeCloseTo(1, 6)
    expect(metresToMiles(1609.344)).toBeCloseTo(1, 6)
  })
})

describe('roundTo', () => {
  it('rounds half away from zero', () => {
    expect(roundTo(2.5)).toBe(3)
    expect(roundTo(-2.5)).toBe(-3)
    expect(roundTo(1.25, 1)).toBe(1.3)
  })

  it('never returns negative zero', () => {
    expect(Object.is(roundTo(-0.2), 0)).toBe(true)
  })
})

describe('formatTemperature', () => {
  it('rounds to whole degrees in the chosen unit', () => {
    expect(formatTemperature(0, 'f')).toBe('32°')
    expect(formatTemperature(22.5, 'c')).toBe('23°')
    expect(formatTemperature(-22.5, 'c')).toBe('-23°')
  })

  it('shows "0°", not "-0°", just below zero', () => {
    expect(formatTemperature(-0.4, 'c')).toBe('0°')
  })

  it('shows a dash for missing values', () => {
    expect(formatTemperature(null, 'f')).toBe('—')
    expect(formatTemperature(undefined, 'c')).toBe('—')
    expect(formatTemperature(Number.NaN, 'c')).toBe('—')
  })
})

describe('formatWindSpeed', () => {
  it('formats each unit', () => {
    expect(formatWindSpeed(16.09344, 'mph')).toBe('10 mph')
    expect(formatWindSpeed(10, 'kmh')).toBe('10 km/h')
    expect(formatWindSpeed(5, 'ms')).toBe('1.4 m/s')
    expect(formatWindSpeed(18.52, 'kn')).toBe('10 kn')
  })

  it('can omit the unit', () => {
    expect(formatWindSpeed(16.09344, 'mph', false)).toBe('10')
  })

  it('shows a dash for missing values', () => {
    expect(formatWindSpeed(null, 'mph')).toBe('—')
  })
})

describe('formatPressure', () => {
  it('uses two decimals for inHg and none for hPa', () => {
    expect(formatPressure(1013.25, 'inhg')).toBe('29.92 inHg')
    expect(formatPressure(1016, 'inhg')).toBe('30.00 inHg')
    expect(formatPressure(1013.25, 'hpa')).toBe('1013 hPa')
  })
})

describe('formatPrecipitation', () => {
  it('formats amounts at the precision of the unit', () => {
    expect(formatPrecipitation(2.54, 'in')).toBe('0.10 in')
    expect(formatPrecipitation(2.54, 'mm')).toBe('2.5 mm')
    expect(formatPrecipitation(0, 'in')).toBe('0.00 in')
  })

  it('reads as "Trace" when a non-zero amount would round to zero', () => {
    expect(formatPrecipitation(0.1, 'in')).toBe('Trace')
    expect(formatPrecipitation(0.04, 'mm')).toBe('Trace')
  })

  it('shows a dash for missing values', () => {
    expect(formatPrecipitation(null, 'mm')).toBe('—')
  })
})

describe('formatSnowfall', () => {
  it('converts centimetres to inches, or keeps centimetres', () => {
    expect(formatSnowfall(2.54, 'in')).toBe('1.0 in')
    expect(formatSnowfall(3, 'mm')).toBe('3.0 cm')
  })
})

describe('formatRainAndSnow', () => {
  it('gives rain alone as a bare amount', () => {
    expect(formatRainAndSnow(2.54, 0, 'in')).toBe('0.10 in')
    expect(formatRainAndSnow(2.54, null, 'mm')).toBe('2.5 mm')
    expect(formatRainAndSnow(0, 0, 'in')).toBe('0.00 in')
  })

  it('names snow, and names both when both fell', () => {
    expect(formatRainAndSnow(0, 2.54, 'in')).toBe('1.0 in snow')
    expect(formatRainAndSnow(null, 3, 'mm')).toBe('3.0 cm snow')
    expect(formatRainAndSnow(2.54, 2.54, 'in')).toBe('0.10 in rain · 1.0 in snow')
  })

  it('shows a dash when neither is known', () => {
    expect(formatRainAndSnow(null, null, 'in')).toBe('—')
  })
})

describe('formatDistance', () => {
  it('keeps one decimal under 10 and none above', () => {
    expect(formatDistance(16093.44, 'mi')).toBe('10 mi')
    expect(formatDistance(800, 'km')).toBe('0.8 km')
    expect(formatDistance(4000, 'mi')).toBe('2.5 mi')
  })
})

describe('formatConcentration', () => {
  it('keeps one decimal under 10 and none above', () => {
    expect(formatConcentration(8.44)).toBe('8.4')
    expect(formatConcentration(212.6)).toBe('213')
    expect(formatConcentration(null)).toBe('—')
  })
})

describe('formatPercent and formatDuration', () => {
  it('formats percentages', () => {
    expect(formatPercent(45.4)).toBe('45%')
    expect(formatPercent(null)).toBe('—')
  })

  it('formats durations', () => {
    expect(formatDuration(32940)).toBe('9 h 9 min')
    expect(formatDuration(1800)).toBe('30 min')
    expect(formatDuration(null)).toBe('—')
  })
})

describe('compassDirection', () => {
  it('maps bearings to 16 points', () => {
    expect(compassDirection(0)).toBe('N')
    expect(compassDirection(90)).toBe('E')
    expect(compassDirection(225)).toBe('SW')
    expect(compassDirection(292.5)).toBe('WNW')
  })

  it('wraps around north and accepts out-of-range bearings', () => {
    expect(compassDirection(360)).toBe('N')
    expect(compassDirection(349)).toBe('N')
    expect(compassDirection(-90)).toBe('W')
    expect(compassDirection(450)).toBe('E')
  })

  it('shows a dash for missing values', () => {
    expect(compassDirection(null)).toBe('—')
  })
})

describe('scales', () => {
  it('categorises the UV index on the rounded value', () => {
    expect(uvCategory(2.4)?.label).toBe('Low')
    expect(uvCategory(2.5)?.label).toBe('Moderate')
    expect(uvCategory(6)?.label).toBe('High')
    expect(uvCategory(8)?.label).toBe('Very high')
    expect(uvCategory(11)?.label).toBe('Extreme')
    expect(uvCategory(null)).toBeNull()
  })

  it('categorises the US AQI', () => {
    expect(usAqiCategory(50)?.label).toBe('Good')
    expect(usAqiCategory(51)?.label).toBe('Moderate')
    expect(usAqiCategory(101)?.label).toBe('Unhealthy for sensitive groups')
    expect(usAqiCategory(151)?.label).toBe('Unhealthy')
    expect(usAqiCategory(201)?.label).toBe('Very unhealthy')
    expect(usAqiCategory(301)?.label).toBe('Hazardous')
    expect(usAqiCategory(null)).toBeNull()
  })
})

describe('defaultUnitsForCountry', () => {
  it('uses US customary units only where they are the norm', () => {
    expect(defaultUnitsForCountry('US')).toEqual(US_UNITS)
    expect(defaultUnitsForCountry('us')).toEqual(US_UNITS)
    expect(defaultUnitsForCountry('FR')).toEqual(METRIC_UNITS)
    expect(defaultUnitsForCountry(null)).toEqual(METRIC_UNITS)
  })
})
