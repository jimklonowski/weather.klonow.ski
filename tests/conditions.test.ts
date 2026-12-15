import { describe, expect, it } from 'vitest'
import {
  CONDITION_ICONS,
  conditionFromText,
  conditionFromWmoCode,
  conditionIcon,
  conditionLabel,
  isPrecipitating
} from '../shared/utils/conditions'

describe('conditionFromWmoCode', () => {
  it('maps WMO weather codes', () => {
    expect(conditionFromWmoCode(0)).toBe('clear')
    expect(conditionFromWmoCode(3)).toBe('cloudy')
    expect(conditionFromWmoCode(48)).toBe('fog')
    expect(conditionFromWmoCode(65)).toBe('heavy-rain')
    expect(conditionFromWmoCode(73)).toBe('snow')
    expect(conditionFromWmoCode(95)).toBe('thunderstorm')
    expect(conditionFromWmoCode(99)).toBe('thunderstorm-hail')
  })

  it('answers unknown for codes it does not know and for missing values', () => {
    expect(conditionFromWmoCode(1234)).toBe('unknown')
    expect(conditionFromWmoCode(null)).toBe('unknown')
    expect(conditionFromWmoCode(undefined)).toBe('unknown')
  })
})

describe('conditionFromText', () => {
  it('maps station sky descriptions', () => {
    expect(conditionFromText('Clear')).toBe('clear')
    expect(conditionFromText('Mostly Cloudy')).toBe('cloudy')
    expect(conditionFromText('Partly Cloudy')).toBe('partly-cloudy')
    expect(conditionFromText('Light Rain')).toBe('rain')
    expect(conditionFromText('Heavy Rain')).toBe('heavy-rain')
    expect(conditionFromText('Fog/Mist')).toBe('fog')
  })

  it('lets the most hazardous phenomenon win', () => {
    expect(conditionFromText('Light Snow and Fog/Mist')).toBe('snow')
    expect(conditionFromText('Thunderstorms and Rain')).toBe('thunderstorm')
    expect(conditionFromText('Thunderstorm with Hail')).toBe('thunderstorm-hail')
    expect(conditionFromText('Light Rain and Snow')).toBe('sleet')
    expect(conditionFromText('Freezing Rain and Fog')).toBe('freezing-rain')
  })

  it('answers unknown for empty or unrecognised text', () => {
    expect(conditionFromText('')).toBe('unknown')
    expect(conditionFromText(null)).toBe('unknown')
    expect(conditionFromText('Volcanic ash')).toBe('unknown')
  })
})

describe('presentation', () => {
  it('uses night wording and icons after dark', () => {
    expect(conditionLabel('clear')).toBe('Sunny')
    expect(conditionLabel('clear', false)).toBe('Clear')
    expect(conditionLabel('rain', false)).toBe('Rain')
    expect(conditionIcon('clear')).toBe('i-meteocons-clear-day-fill')
    expect(conditionIcon('clear', false)).toBe('i-meteocons-clear-night-fill')
  })

  it('treats an unknown day flag as day', () => {
    expect(conditionLabel('clear', null)).toBe('Sunny')
    expect(conditionIcon('clear', null)).toBe('i-meteocons-clear-day-fill')
  })

  it('lists every icon once, in the form the bundler expects', () => {
    expect(CONDITION_ICONS.length).toBeGreaterThan(10)
    expect(new Set(CONDITION_ICONS).size).toBe(CONDITION_ICONS.length)
    expect(CONDITION_ICONS.every(name => /^meteocons:[a-z-]+$/.test(name))).toBe(true)
    expect(CONDITION_ICONS).toContain('meteocons:clear-night-fill')
  })

  it('knows when something is falling', () => {
    expect(isPrecipitating('snow')).toBe(true)
    expect(isPrecipitating('thunderstorm')).toBe(true)
    expect(isPrecipitating('fog')).toBe(false)
    expect(isPrecipitating('unknown')).toBe(false)
  })
})
