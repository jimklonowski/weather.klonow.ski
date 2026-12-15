import { describe, expect, it } from 'vitest'
import type { AirQuality, DailyForecast, Forecast, HourlyForecast, SkyEvent, WeatherAlert } from '../shared/types/weather'
import type { HeadsUp, HeadsUpInput, HeadsUpKind } from '../shared/utils/headsup'
import { buildHeadsUps, createHeadsUpFormat, kindsCoveredByAlerts } from '../shared/utils/headsup'
import { METRIC_UNITS, US_UNITS } from '../shared/utils/units'
import { airQuality, dailySeries, forecastOf, hourlySeries, modelConditions } from './fixtures/builders'

const CHICAGO = 'America/Chicago'
const US = createHeadsUpFormat(US_UNITS, '12h', CHICAGO)

/** 10 AM on Monday 14 December 2026 in Chicago (UTC−6). */
const NOW = '2026-12-14T16:00:00Z'
const HOUR = 3600 * 1000

/** ISO time `hours` after NOW. */
const after = (hours: number) => new Date(Date.parse(NOW) + hours * HOUR).toISOString()

/**
 * Hourly steps from local midnight yesterday, described by their offset in hours from NOW.
 * Remember that a step's precipitation fields cover the hour *ending* at it: rain between 1 PM
 * and 2 PM (offsets 3 to 4) is written on the step at offset 4.
 */
function hourly(each: (offset: number) => Partial<HourlyForecast> = () => ({})): HourlyForecast[] {
  return hourlySeries('2026-12-13T06:00:00Z', 120, index => each(index - 34))
}

/** Daily entries from yesterday, described by their offset in days from today. */
function daily(each: (offset: number) => Partial<DailyForecast> = () => ({})): DailyForecast[] {
  return dailySeries('2026-12-13', 10, index => each(index - 1))
}

const RAIN: Partial<HourlyForecast> = { condition: 'rain', precipitationProbability: 80, precipitation: 2.54 }

interface Scenario {
  hours?: (offset: number) => Partial<HourlyForecast>
  days?: (offset: number) => Partial<DailyForecast>
  forecast?: Partial<Forecast>
  airQuality?: AirQuality | null
  alerts?: Partial<WeatherAlert>[]
  sky?: SkyEvent[]
  now?: string
}

function input(scenario: Scenario = {}): HeadsUpInput {
  return {
    forecast: forecastOf(hourly(scenario.hours), daily(scenario.days), scenario.forecast),
    airQuality: scenario.airQuality ?? null,
    alerts: (scenario.alerts ?? []) as WeatherAlert[],
    sky: scenario.sky ?? [],
    now: scenario.now ?? NOW
  }
}

function headsUps(scenario: Scenario = {}, format = US): HeadsUp[] {
  return buildHeadsUps(input(scenario), format)
}

function find(scenario: Scenario, kind: HeadsUpKind, format = US): HeadsUp | undefined {
  return headsUps(scenario, format).find(item => item.kind === kind)
}

describe('buildHeadsUps', () => {
  it('says nothing about an unremarkable day', () => {
    expect(headsUps()).toEqual([])
  })

  it('returns the most important first, one of each kind', () => {
    const items = headsUps({
      hours: offset => offset >= 4 && offset <= 7
        ? { condition: 'freezing-rain', precipitationProbability: 90, precipitation: 1, windGust: 70 }
        : { windGust: 70 },
      days: offset => offset >= 1 ? { temperatureMax: -2 } : {}
    })
    expect(items.map(item => item.kind)).toEqual(['ice', 'wind', 'tomorrow-change'])
    expect(items.map(item => item.priority)).toEqual([...items.map(item => item.priority)].sort((a, b) => b - a))
  })
})

describe('rain', () => {
  it('says when rain starts, how long it lasts and how much falls', () => {
    const rain = find({ hours: offset => offset >= 4 && offset <= 7 ? RAIN : {} }, 'rain')
    expect(rain).toMatchObject({
      tone: 'notice',
      title: 'Rain starts around 1 PM',
      detail: 'Bring an umbrella. It lasts until about 5 PM, with about 0.40 in expected.'
    })
  })

  it('uses the visitor\'s units and clock', () => {
    const metric = createHeadsUpFormat(METRIC_UNITS, '24h', CHICAGO)
    const rain = find({ hours: offset => offset >= 4 && offset <= 7 ? RAIN : {} }, 'rain', metric)
    expect(rain?.title).toBe('Rain starts around 13:00')
    expect(rain?.detail).toContain('until about 17:00')
    expect(rain?.detail).toContain('10.2 mm')
  })

  it('marks a start after midnight as tomorrow', () => {
    const rain = find({ hours: offset => offset >= 16 ? RAIN : {}, now: after(6) }, 'rain')
    expect(rain?.title).toBe('Rain starts around 1 AM tomorrow')
  })

  it('calls a trace a few showers', () => {
    const showers = find({ hours: offset => offset === 4 ? { condition: 'rain-showers', precipitationProbability: 60, precipitation: 0.3 } : {} }, 'rain')
    expect(showers).toMatchObject({ title: 'A few showers around 1 PM', detail: 'Bring an umbrella.' })
  })

  it('ignores rain that is unlikely, or more than half a day off', () => {
    expect(find({ hours: offset => offset >= 4 && offset <= 7 ? { ...RAIN, precipitationProbability: 20 } : {} }, 'rain')).toBeUndefined()
    expect(find({ hours: offset => offset >= 15 ? RAIN : {} }, 'rain')).toBeUndefined()
  })

  it('does not let one dry hour end a spell of rain', () => {
    const rain = find({ hours: offset => offset >= 4 && offset <= 8 && offset !== 6 ? RAIN : {} }, 'rain')
    expect(rain?.detail).toContain('until about 6 PM')
  })

  it('says "within the hour" when the hour has rain in it but none is falling yet', () => {
    const rain = find({ hours: offset => offset >= 1 && offset <= 3 ? RAIN : {} }, 'rain')
    expect(rain?.title).toBe('Rain starts within the hour')
  })

  it('counts the minutes when 15-minute data sees it coming', () => {
    const minutely = [15, 30, 45, 60, 75, 90].map(minutes => ({
      time: new Date(Date.parse(NOW) + minutes * 60000).toISOString(),
      // Dry until 10:30, then raining.
      precipitation: minutes >= 45 ? 0.4 : 0
    }))
    const rain = find({ hours: offset => offset >= 1 && offset <= 3 ? RAIN : {}, forecast: { minutely } }, 'rain')
    expect(rain?.title).toBe('Rain starts in about 30 minutes')
  })

  it('says when rain that is falling now will end', () => {
    const rain = find({
      hours: offset => offset >= 1 && offset <= 3 ? RAIN : {},
      forecast: { current: modelConditions({ condition: 'rain', precipitation: 1.2 }) }
    }, 'rain')
    expect(rain).toMatchObject({ tone: 'good', title: 'Rain ends around 1 PM', detail: null })
  })

  it('counts the minutes to the end when 15-minute data shows it stopping', () => {
    const minutely = [0, 15, 30, 45, 60, 75, 90].map(minutes => ({
      time: new Date(Date.parse(NOW) + minutes * 60000).toISOString(),
      // Raining until 10:20, dry from then on.
      precipitation: minutes <= 15 ? 0.5 : 0
    }))
    const rain = find({
      hours: offset => offset === 1 ? RAIN : {},
      forecast: { minutely, current: modelConditions({ condition: 'rain', precipitation: 0.5 }) }
    }, 'rain')
    expect(rain?.title).toBe('Rain stops in about 15 minutes')
  })

  it('points out a dry gap in a wet day instead of an ending', () => {
    const scenario: Scenario = {
      hours: offset => (offset >= 1 && offset <= 2) || (offset >= 6 && offset <= 9) ? RAIN : {},
      forecast: { current: modelConditions({ condition: 'rain', precipitation: 1 }) }
    }
    expect(find(scenario, 'dry-window')).toMatchObject({
      tone: 'good',
      title: 'Dry from about 12 PM to 3 PM',
      detail: 'Rain returns after that.'
    })
    expect(find(scenario, 'rain')).toBeUndefined()
  })

  it('mentions rain with no end in sight only when it adds up', () => {
    const steady = (amount: number): Scenario => ({
      hours: offset => offset >= 1 ? { ...RAIN, precipitation: amount } : {},
      forecast: { current: modelConditions({ condition: 'rain', precipitation: amount }) }
    })
    expect(find(steady(0.5), 'rain')).toBeUndefined()
    expect(find(steady(2.54), 'rain')).toMatchObject({
      title: 'No break in the rain before 4 AM tomorrow',
      detail: 'About 1.80 in more expected by then.'
    })
  })
})

describe('snow, ice and storms', () => {
  it('gives the accumulation for snow', () => {
    const snow = find({
      hours: offset => offset >= 6 && offset <= 12 ? { condition: 'snow', precipitationProbability: 90, precipitation: 1, snowfall: 1.27 } : {}
    }, 'snow')
    expect(snow).toMatchObject({ tone: 'warning', title: 'Snow starts around 3 PM', detail: 'About 3.5 in by 10 PM.' })
  })

  it('plays down flurries', () => {
    const snow = find({
      hours: offset => offset === 5 ? { condition: 'snow-showers', precipitationProbability: 60, precipitation: 0.2, snowfall: 0.2 } : {}
    }, 'snow')
    expect(snow).toMatchObject({ tone: 'notice', title: 'Light snow starts around 2 PM', detail: 'Little or no accumulation expected.' })
  })

  it('says how much more is coming when snow is already falling', () => {
    const snow = find({
      hours: offset => offset >= 1 && offset <= 4 ? { condition: 'snow', precipitationProbability: 90, precipitation: 1, snowfall: 1.27 } : {},
      forecast: { current: modelConditions({ condition: 'snow' }) }
    }, 'snow')
    expect(snow).toMatchObject({ title: 'Snow ends around 2 PM', detail: 'About 2.0 in more before then.' })
  })

  it('warns about freezing rain ahead of everything else', () => {
    const [first] = headsUps({
      hours: offset => offset >= 8 && offset <= 11 ? { condition: 'freezing-rain', precipitationProbability: 70, precipitation: 0.8 } : {}
    })
    expect(first).toMatchObject({
      kind: 'ice',
      tone: 'warning',
      title: 'Freezing rain starts around 5 PM',
      detail: 'Roads and sidewalks may turn icy. It lasts until about 9 PM.'
    })
  })

  it('names the hours with thunder inside a spell of rain', () => {
    const scenario: Scenario = {
      hours: (offset) => {
        if (offset === 6 || offset === 7) return { ...RAIN, condition: 'thunderstorm' }
        return offset >= 4 && offset <= 8 ? RAIN : {}
      }
    }
    expect(find(scenario, 'storms')).toMatchObject({
      tone: 'warning',
      title: 'Thunderstorms likely from 3 PM to 5 PM',
      detail: 'Rain starts around 1 PM. Head indoors when you hear thunder.'
    })
    // The storm line covers it; there is no second line about the same rain.
    expect(find(scenario, 'rain')).toBeUndefined()
  })
})

describe('temperature', () => {
  it('flags a sharp fall during the day', () => {
    const drop = find({
      hours: offset => ({ temperature: offset >= 4 ? 8 : 18 }),
      forecast: { current: modelConditions({ temperature: 18 }) }
    }, 'temperature-drop')
    expect(drop).toMatchObject({ title: 'About 18° colder by 2 PM', detail: 'Bring a jacket: 64° now, 46° then.' })
  })

  it('takes "now" from the conditions the page shows, when given', () => {
    const scenario = input({ hours: offset => ({ temperature: offset >= 4 ? 8 : 18 }) })
    const drop = buildHeadsUps({ ...scenario, current: modelConditions({ temperature: 20 }) }, US)
      .find(item => item.kind === 'temperature-drop')
    expect(drop?.detail).toBe('Bring a jacket: 68° now, 46° then.')
  })

  it('does not tell someone already out in the cold to bring a jacket', () => {
    const drop = find({
      hours: offset => ({ temperature: offset >= 4 ? -12 : 2 }),
      forecast: { current: modelConditions({ temperature: 2 }) }
    }, 'temperature-drop')
    expect(drop?.detail).toBe('Add a layer: 36° now, 10° then.')
  })

  it('does not flag ordinary cooling, a fall that stays warm, or one after dark', () => {
    const fall = (from: number, to: number, now = NOW): Scenario => ({
      hours: offset => ({ temperature: offset >= 4 ? to : from }),
      forecast: { current: modelConditions({ temperature: from }) },
      now
    })
    expect(find(fall(18, 13), 'temperature-drop')).toBeUndefined()
    expect(find(fall(32, 22), 'temperature-drop')).toBeUndefined()
    expect(find(fall(18, 8, after(13)), 'temperature-drop')).toBeUndefined()
  })

  it('suggests layers for a cold start and a warm afternoon', () => {
    const rise = find({
      hours: offset => ({ temperature: offset >= 5 ? 16 : 2 }),
      forecast: { current: modelConditions({ temperature: 2 }) }
    }, 'temperature-rise')
    expect(rise).toMatchObject({ title: 'About 25° warmer by 3 PM', detail: 'Dress in layers: 36° now, 61° then.' })
  })

  it('compares tomorrow with today', () => {
    expect(find({ days: offset => offset === 1 ? { temperatureMax: -2 } : {} }, 'tomorrow-change')).toMatchObject({
      title: 'Much colder tomorrow',
      detail: 'High of 28°, down from 46° today.'
    })
    expect(find({ days: offset => offset === 1 ? { temperatureMax: 16 } : {} }, 'tomorrow-change')).toMatchObject({
      title: 'Much warmer tomorrow',
      detail: 'High of 61°, up from 46° today.'
    })
    expect(find({ days: offset => offset === 1 ? { temperatureMax: 11 } : {} }, 'tomorrow-change')).toBeUndefined()
  })

  it('compares today with yesterday, in the first part of the day only', () => {
    const scenario: Scenario = { days: offset => offset === -1 ? { temperatureMax: 16 } : {} }
    expect(find(scenario, 'yesterday-change')).toMatchObject({
      title: 'Colder than yesterday',
      detail: 'High of 46° today, 15° lower than yesterday.'
    })
    expect(find({ ...scenario, now: after(6) }, 'yesterday-change')).toBeUndefined()
  })

  const mildYesterday = (offset: number) => offset === -1 ? { temperatureMin: 3 } : {}

  it('announces the first freeze after a day without one', () => {
    const freeze = find({ hours: offset => ({ temperature: offset >= 10 ? -2 : 5 }), days: mildYesterday }, 'freeze')
    expect(freeze?.title).toBe('Dropping below freezing this evening')
    expect(freeze?.detail).toBe('Low of 28° around 8 PM. Cover tender plants and watch for icy patches.')
  })

  it('does not announce a freeze where it has been freezing anyway', () => {
    // Below freezing yesterday (the fixture's default low), or in the small hours of today.
    expect(find({ hours: offset => ({ temperature: offset >= 10 ? -2 : 5 }) }, 'freeze')).toBeUndefined()
    expect(find({ hours: offset => ({ temperature: offset >= 10 || offset === -8 ? -2 : 5 }), days: mildYesterday }, 'freeze')).toBeUndefined()
  })

  it('reports a bitter feels-like temperature', () => {
    const chill = find({ hours: offset => offset === 2 ? { temperature: -8, apparentTemperature: -20 } : {} }, 'wind-chill')
    expect(chill).toMatchObject({
      tone: 'notice',
      title: 'Feels like -4° this afternoon',
      detail: 'The air is 18°; wind does the rest. Cover exposed skin.'
    })
    expect(find({ hours: offset => offset === 2 ? { temperature: -18, apparentTemperature: -30 } : {} }, 'wind-chill')?.tone).toBe('warning')
  })

  it('reports a sweltering feels-like temperature', () => {
    const heat = find({ hours: offset => offset === 5 ? { temperature: 34, apparentTemperature: 39 } : {} }, 'heat')
    expect(heat).toMatchObject({
      title: 'Feels like 102° this afternoon',
      detail: 'Hottest around 3 PM. Drink water and take breaks in the shade.'
    })
  })
})

describe('wind, sun, fog and air', () => {
  it('reports strong gusts and when they peak', () => {
    const wind = find({ hours: offset => offset === 5 ? { windGust: 72 } : {} }, 'wind')
    expect(wind).toMatchObject({
      tone: 'notice',
      title: 'Gusts to 45 mph this afternoon',
      detail: 'Strongest around 3 PM. Secure anything loose outdoors.'
    })
    expect(find({ hours: offset => offset === 5 ? { windGust: 90 } : {} }, 'wind')?.tone).toBe('warning')
    expect(find({ hours: offset => offset === 5 ? { windGust: 50 } : {} }, 'wind')).toBeUndefined()
  })

  it('gives the hours of very high UV', () => {
    const uv = find({ hours: offset => offset >= 1 && offset <= 5 ? { uvIndex: offset === 3 ? 9.4 : 8.2 } : {} }, 'uv')
    expect(uv).toMatchObject({
      title: 'Very high UV from 11 AM to 3 PM',
      detail: 'The UV index peaks at 9. Sunscreen and a hat if you are outside.'
    })
    expect(find({ hours: offset => offset >= 1 && offset <= 5 ? { uvIndex: 6 } : {} }, 'uv')).toBeUndefined()
  })

  it('says when fog that is here will lift', () => {
    const fog = find({ hours: offset => offset >= -2 && offset <= 2 ? { condition: 'fog', visibility: 400 } : {} }, 'fog')
    expect(fog).toMatchObject({
      tone: 'warning',
      title: 'Dense fog until about 1 PM',
      detail: 'Visibility down to 0.2 mi. Allow extra travel time.'
    })
  })

  it('warns of fog on the way, but not of thin or passing fog', () => {
    const fog = find({ hours: offset => offset >= 8 && offset <= 11 ? { condition: 'fog', visibility: 600 } : {} }, 'fog')
    expect(fog?.title).toBe('Dense fog likely this evening')
    expect(fog?.detail).toBe('From around 6 PM. Visibility down to 0.4 mi. Allow extra travel time.')
    expect(find({ hours: offset => offset >= 8 && offset <= 11 ? { condition: 'fog', visibility: 5000 } : {} }, 'fog')).toBeUndefined()
    expect(find({ hours: offset => offset === 8 ? { condition: 'fog', visibility: 600 } : {} }, 'fog')).toBeUndefined()
  })

  it('reports poor air quality now', () => {
    expect(find({ airQuality: airQuality({ usAqi: 132 }) }, 'air-quality')).toMatchObject({
      tone: 'notice',
      title: 'Air quality is unhealthy for sensitive groups',
      detail: 'Modelled US AQI of 132. Take it easy outdoors if you are sensitive to it.'
    })
    expect(find({ airQuality: airQuality({ usAqi: 170 }) }, 'air-quality')).toMatchObject({
      tone: 'warning',
      title: 'Air quality is unhealthy',
      detail: 'Modelled US AQI of 170. Limit time outdoors.'
    })
  })

  it('reports air quality that is about to get worse', () => {
    const worsening = airQuality({ usAqi: 60, hourly: [2, 4, 6].map(offset => ({ time: after(offset), usAqi: offset === 4 ? 124 : 80 })) })
    expect(find({ airQuality: worsening }, 'air-quality')).toMatchObject({
      title: 'Air quality worsens this afternoon',
      detail: 'Modelled US AQI rises to about 124 around 2 PM: unhealthy for sensitive groups.'
    })
    expect(find({ airQuality: airQuality({ usAqi: 60 }) }, 'air-quality')).toBeUndefined()
  })

  it('mentions an early sunset once it is near', () => {
    // The fixture's sun sets at 4:20 PM after 9 h 10 min of daylight.
    expect(find({ now: after(4.5) }, 'early-sunset')).toMatchObject({
      title: 'Sun sets at 4:20 PM',
      detail: '9 h 10 min of daylight today.'
    })
    expect(find({}, 'early-sunset')).toBeUndefined()
    expect(find({ now: after(4.5), days: () => ({ daylightDuration: 50000 }) }, 'early-sunset')).toBeUndefined()
  })
})

describe('good news and the days ahead', () => {
  const NICE: Partial<DailyForecast> = { condition: 'clear', temperatureMax: 22, precipitationProbabilityMax: 5, windGustMax: 20 }

  it('picks out the nicest day of the week', () => {
    expect(find({ days: offset => offset === 0 ? NICE : {} }, 'nice-day')).toMatchObject({
      tone: 'good',
      title: 'Nicest day of the week',
      detail: 'Sunny with a high of 72°.'
    })
    expect(find({ days: offset => offset === 0 || offset === 3 ? NICE : {} }, 'nice-day')?.title).toBe('One of the nicest days this week')
  })

  it('does not call a day special when the whole week is like it, or late in the day', () => {
    expect(find({ days: () => NICE }, 'nice-day')).toBeUndefined()
    expect(find({ days: offset => offset === 0 ? NICE : {}, now: after(6) }, 'nice-day')).toBeUndefined()
  })

  it('suggests open windows after a hot day with a cool, dry night', () => {
    const scenario: Scenario = {
      now: after(6),
      hours: () => ({ temperature: 16, dewPoint: 10, windGust: 15 }),
      days: offset => offset === 0 ? { temperatureMax: 28 } : {},
      forecast: { current: modelConditions({ temperature: 17 }) }
    }
    expect(find(scenario, 'open-windows')).toMatchObject({
      tone: 'good',
      title: 'Good night for open windows',
      detail: 'Cooling to 61° with dry air and light wind.'
    })
    expect(find({ ...scenario, hours: () => ({ temperature: 16, dewPoint: 19, windGust: 15 }) }, 'open-windows')).toBeUndefined()
    expect(find({ ...scenario, airQuality: airQuality({ usAqi: 140 }) }, 'open-windows')).toBeUndefined()
  })

  it('sums up the weekend from Thursday on', () => {
    // Thursday 17 December; the 19th and 20th are three and four days after the fixture's "yesterday + 1".
    const thursday = after(72)
    const wetSaturday: Scenario = {
      now: thursday,
      days: offset => offset === 5 ? { precipitationProbabilityMax: 80, precipitationSum: 6 } : {}
    }
    expect(find(wetSaturday, 'weekend')).toMatchObject({
      title: 'Weekend: rain Saturday, dry Sunday',
      detail: 'Highs of 46° Saturday and 46° Sunday.'
    })
    expect(find({ now: thursday }, 'weekend')).toBeUndefined()
    expect(find({ ...wetSaturday, now: NOW }, 'weekend')).toBeUndefined()
  })

  it('describes a weekend of the same weather in one phrase', () => {
    const snowy = find({
      now: after(72),
      days: offset => offset === 5 || offset === 6 ? { precipitationProbabilityMax: 80, precipitationSum: 6, snowfallSum: 6 } : {}
    }, 'weekend')
    expect(snowy?.title).toBe('Weekend: snow both days')
  })

  it('points out a big swing later in the week', () => {
    expect(find({ days: offset => offset >= 3 ? { temperatureMax: -4 } : {} }, 'big-change')).toMatchObject({
      title: 'Big cooldown Thursday',
      detail: 'High of 25°, down from 46° on Wednesday.'
    })
  })

  it('mentions snow later in the week', () => {
    expect(find({ days: offset => offset === 2 ? { snowfallSum: 10 } : {} }, 'snow-ahead')).toMatchObject({
      title: 'Snow on Wednesday',
      detail: 'About 3.9 in expected.'
    })
    expect(find({ days: offset => offset === 1 ? { snowfallSum: 10 } : {} }, 'snow-ahead')?.title).toBe('Snow tomorrow')
  })

  it('does not repeat tomorrow\'s snow when the hourly forecast has already announced it', () => {
    const scenario: Scenario = {
      hours: offset => offset >= 10 ? { condition: 'snow', precipitationProbability: 90, precipitation: 1, snowfall: 1 } : {},
      days: offset => offset === 1 ? { snowfallSum: 10 } : {}
    }
    expect(find(scenario, 'snow')).toBeDefined()
    expect(find(scenario, 'snow-ahead')).toBeUndefined()
  })
})

describe('official alerts', () => {
  const gusty: Scenario = { hours: offset => offset === 5 ? { windGust: 72 } : {} }

  it('leaves out what an active alert already says', () => {
    expect(find({ ...gusty, alerts: [{ event: 'Wind Advisory' }] }, 'wind')).toBeUndefined()
    expect(find({ ...gusty, alerts: [{ event: 'Flood Watch' }] }, 'wind')).toBeDefined()
  })

  it('maps alert names to the kinds they cover', () => {
    const covered = (event: string) => [...kindsCoveredByAlerts([{ event } as WeatherAlert])]
    expect(covered('Winter Storm Warning')).toEqual(['snow', 'ice', 'snow-ahead'])
    expect(covered('Wind Chill Advisory')).toEqual(['wind-chill', 'freeze'])
    expect(covered('High Wind Warning')).toEqual(['wind'])
    expect(covered('Dense Fog Advisory')).toEqual(['fog'])
    expect(covered('Severe Thunderstorm Watch')).toEqual(['storms'])
    expect(covered('Excessive Heat Warning')).toEqual(['heat'])
    expect(covered('Air Quality Alert')).toEqual(['air-quality'])
    expect(covered('Flood Warning')).toEqual([])
  })
})

describe('the sky', () => {
  const clear = (offset: number) => ({ cloudCover: offset >= 0 ? 10 : 80 })
  const overcast = () => ({ cloudCover: 95 })

  const fullMoon: SkyEvent = {
    kind: 'full-moon', time: after(6.8), start: after(6.8), end: after(22), fullAt: after(9.5), supermoon: true
  }

  it('announces a full moon on a clear night', () => {
    expect(find({ hours: clear, sky: [fullMoon] }, 'full-moon')).toMatchObject({
      tone: 'sky',
      title: 'Supermoon tonight',
      detail: 'Rises at 4:48 PM. It is near its closest to Earth, so slightly bigger and brighter than usual. Skies should be clear.'
    })
    expect(find({ hours: clear, sky: [{ ...fullMoon, supermoon: false }] }, 'full-moon')?.title).toBe('Full moon tonight')
  })

  it('keeps quiet about the sky when it is overcast', () => {
    expect(find({ hours: overcast, sky: [fullMoon] }, 'full-moon')).toBeUndefined()
  })

  it('drops an event once it is over', () => {
    expect(find({ hours: clear, sky: [fullMoon], now: after(23) }, 'full-moon')).toBeUndefined()
  })

  it('still mentions an eclipse under cloud, with the caveat', () => {
    const eclipse: SkyEvent = {
      kind: 'lunar-eclipse', type: 'total', time: after(19.5), start: after(18), end: after(21), totalStart: after(19), totalEnd: after(20), obscuration: 1
    }
    expect(find({ hours: overcast, sky: [eclipse] }, 'lunar-eclipse')).toMatchObject({
      title: 'Total lunar eclipse tonight',
      detail: 'The moon turns red from 5:00 AM to 6:00 AM. Cloud may hide it.'
    })
  })

  it('describes a partial lunar eclipse by how much is covered', () => {
    const eclipse: SkyEvent = {
      kind: 'lunar-eclipse', type: 'partial', time: after(12.5), start: after(11), end: after(14), totalStart: null, totalEnd: null, obscuration: 0.93
    }
    expect(find({ hours: clear, sky: [eclipse] }, 'lunar-eclipse')).toMatchObject({
      title: 'Partial lunar eclipse tonight',
      detail: 'Earth\'s shadow covers up to 93% of the moon, deepest at 10:30 PM. Skies should be clear.'
    })
  })

  it('gives a solar eclipse with its safety line', () => {
    const eclipse: SkyEvent = { kind: 'solar-eclipse', type: 'partial', time: after(3.5), start: after(2.25), end: after(4.75), obscuration: 0.43 }
    expect(find({ hours: clear, sky: [eclipse] }, 'solar-eclipse')).toMatchObject({
      title: 'Partial solar eclipse at 1:30 PM',
      detail: 'The moon covers 43% of the sun, from 12:15 PM to 2:45 PM. Never look at the sun without eclipse glasses. Skies should be clear.'
    })
  })

  it('says when to watch a meteor shower and warns about moonlight', () => {
    const shower: SkyEvent = {
      kind: 'meteor-shower', name: 'Geminid', time: after(16), start: after(9), end: after(20), peak: after(5), zenithalHourlyRate: 120, moonlight: 0.8
    }
    expect(find({ hours: clear, sky: [shower] }, 'meteor-shower')).toMatchObject({
      title: 'Geminid meteor shower peaks tonight',
      detail: 'Best around 2 AM: up to 120 meteors an hour under a dark sky. A bright moon will hide the fainter ones. Skies should be clear.'
    })
    expect(find({ hours: clear, sky: [{ ...shower, time: after(40), start: after(33), end: after(44) }] }, 'meteor-shower')?.title)
      .toBe('Geminid meteor shower peaks tomorrow night')
  })

  it('says where to look for a pairing of planets', () => {
    const pair: SkyEvent = {
      kind: 'conjunction', time: after(7), start: after(7), end: after(8.25), bodies: ['Venus', 'Mars'], separation: 0.3, direction: 'SW', when: 'evening'
    }
    expect(find({ hours: clear, sky: [pair] }, 'conjunction')).toMatchObject({
      title: 'Venus and Mars close together tonight',
      detail: 'Look southwest around 5:00 PM; they are 0.3° apart. Skies should be clear.'
    })
    const morning: SkyEvent = { ...pair, time: after(20), start: after(19.25), end: after(20.5), bodies: ['Moon', 'Jupiter'], separation: 3.3, direction: 'W', when: 'morning' }
    expect(find({ hours: clear, sky: [morning] }, 'conjunction')?.title).toBe('The moon passes close to Jupiter before sunrise tomorrow')
  })

  it('announces possible aurora with where to look', () => {
    const aurora: SkyEvent = { kind: 'aurora', time: after(8), start: after(8), end: after(14), kp: 6.67, hemisphere: 'north' }
    expect(find({ hours: clear, sky: [aurora] }, 'aurora')).toMatchObject({
      title: 'Northern lights possible tonight',
      detail: 'Geomagnetic activity is forecast to reach Kp 7 between 6 PM and 12 AM. Look north, away from city lights. Skies should be clear.'
    })
  })

  it('gives the next space-station pass that the sky allows', () => {
    const pass = (offset: number): SkyEvent => ({
      kind: 'space-station', time: after(offset), start: after(offset), end: after(offset + 4 / 60), maxElevation: 62, from: 'NW', to: 'SE'
    })
    expect(find({ hours: clear, sky: [pass(8.8)] }, 'space-station')).toMatchObject({
      title: 'Space station passes over at 6:48 PM',
      detail: 'A bright, steady light crossing from the northwest to the southeast for about 4 minutes, up to 62° above the horizon.'
    })
    // Cloud at the first pass, clear by the second.
    const clearing = (offset: number) => ({ cloudCover: offset < 12 ? 95 : 5 })
    expect(find({ hours: clearing, sky: [pass(8.8), pass(19.5)] }, 'space-station')?.title).toBe('Space station passes over at 5:30 AM tomorrow')
  })

  it('ranks the sky below the weather', () => {
    const items = headsUps({ hours: offset => ({ ...clear(offset), ...(offset === 5 ? { windGust: 72 } : {}) }), sky: [fullMoon] })
    expect(items.map(item => item.kind)).toEqual(['wind', 'full-moon'])
  })
})
