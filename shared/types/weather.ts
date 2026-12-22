/**
 * Normalized weather data model.
 *
 * Everything the app renders is expressed in these types. Provider adapters (server/providers)
 * translate upstream responses into them; UI code never sees a provider field name.
 *
 * Conventions:
 *  - Units are fixed: °C, km/h, hPa, mm (liquid), cm (snow), metres, percent.
 *  - Timestamps are ISO-8601 UTC strings.
 *  - A value the provider did not supply is `null`.
 */

export interface Coordinates {
  latitude: number
  longitude: number
}

/** Who produced a piece of data, for attribution. */
export interface DataSource {
  id: string
  name: string
  url: string
  license?: string
}

/** Whether a value was measured or computed by a forecast model. */
export type DataKind = 'observation' | 'model'

export interface WeatherLocation extends Coordinates {
  /** URL token: `chicago-illinois-us-g4887398` or `41.85,-87.65`. */
  id: string
  name: string
  /** State, province or region. */
  admin1: string | null
  country: string | null
  countryCode: string | null
  /** IANA time zone, when the geocoder knows it. The forecast always carries one. */
  timezone: string | null
  /** How the location was identified. */
  kind: 'place' | 'coordinates'
}

export type ConditionCode
  = | 'clear'
    | 'mostly-clear'
    | 'partly-cloudy'
    | 'cloudy'
    | 'fog'
    | 'drizzle'
    | 'freezing-drizzle'
    | 'rain'
    | 'heavy-rain'
    | 'freezing-rain'
    | 'sleet'
    | 'snow'
    | 'heavy-snow'
    | 'rain-showers'
    | 'snow-showers'
    | 'thunderstorm'
    | 'thunderstorm-hail'
    | 'unknown'

/** Instantaneous conditions; shared by model "current" output and station observations. */
export interface ConditionValues {
  /** Valid time of the values. */
  time: string
  condition: ConditionCode
  isDay: boolean | null
  temperature: number | null
  apparentTemperature: number | null
  humidity: number | null
  dewPoint: number | null
  /** Mean sea-level pressure, hPa. */
  pressure: number | null
  windSpeed: number | null
  windGust: number | null
  /** Direction the wind blows from, degrees clockwise from north. */
  windDirection: number | null
  /** Metres. */
  visibility: number | null
  cloudCover: number | null
  /** Liquid-equivalent precipitation over the preceding hour, mm. */
  precipitation: number | null
  uvIndex: number | null
}

export interface CurrentConditions extends ConditionValues {
  kind: DataKind
  source: DataSource
}

export interface WeatherStation extends Coordinates {
  id: string
  name: string
  /** Distance from the requested point, km. */
  distanceKm: number | null
}

export interface Observation extends CurrentConditions {
  kind: 'observation'
  station: WeatherStation
}

export interface ObservationResult {
  /** False when the provider does not cover this point. */
  supported: boolean
  /** `unavailable` = covered, but the provider failed or had no usable report. */
  status: 'ok' | 'unavailable'
  observation: Observation | null
  fetchedAt: string
}

/**
 * One hourly step. Most values are instantaneous at `time`. The precipitation fields
 * (`precipitationProbability`, `precipitation`, `snowfall`, and the precipitation part of
 * `condition`) describe the hour *ending* at `time`: rain reported at 14:00 fell between 13:00
 * and 14:00.
 */
export interface HourlyForecast {
  time: string
  condition: ConditionCode
  isDay: boolean | null
  temperature: number | null
  apparentTemperature: number | null
  humidity: number | null
  dewPoint: number | null
  precipitationProbability: number | null
  /** Everything that fell, as liquid: rain plus the water in the snow, mm. */
  precipitation: number | null
  /** The liquid part alone (rain and showers), mm. */
  rain: number | null
  /** Depth of new snow, cm. */
  snowfall: number | null
  cloudCover: number | null
  pressure: number | null
  visibility: number | null
  windSpeed: number | null
  windGust: number | null
  windDirection: number | null
  uvIndex: number | null
}

export interface DailyForecast {
  /** Calendar date in the location's time zone, `YYYY-MM-DD`. */
  date: string
  /** Start of that local day. */
  time: string
  condition: ConditionCode
  temperatureMax: number | null
  temperatureMin: number | null
  apparentTemperatureMax: number | null
  apparentTemperatureMin: number | null
  sunrise: string | null
  sunset: string | null
  /** Seconds. */
  daylightDuration: number | null
  uvIndexMax: number | null
  /** Rain plus the water in the snow, mm. */
  precipitationSum: number | null
  /** The liquid part alone (rain and showers), mm. */
  rainSum: number | null
  /** Depth of new snow, cm. */
  snowfallSum: number | null
  precipitationProbabilityMax: number | null
  windSpeedMax: number | null
  windGustMax: number | null
  windDirectionDominant: number | null
}

/** Precipitation over one 15-minute step from a high-resolution model. */
export interface MinutelyPrecipitation {
  /** End of the 15 minutes the amount fell in. */
  time: string
  /** Liquid-equivalent precipitation, mm. */
  precipitation: number | null
  /** Depth of new snow, cm; what is not snow fell as rain. */
  snowfall: number | null
}

export interface Forecast {
  coordinates: Coordinates
  /** IANA time zone of the forecast point. */
  timezone: string
  utcOffsetSeconds: number
  elevation: number | null
  /** Model-derived conditions for the current time step. */
  current: CurrentConditions
  /**
   * 15-minute precipitation for the next few hours. Empty where the provider has no model that
   * resolves 15 minutes: values interpolated from hourly data are never passed off as such.
   */
  minutely: MinutelyPrecipitation[]
  /** Starts at the beginning of the current local day. */
  hourly: HourlyForecast[]
  /** Starts with yesterday, so "than yesterday" can be answered. */
  daily: DailyForecast[]
  source: DataSource
  /** When this server fetched the data from the provider. */
  fetchedAt: string
}

export type AlertSeverity = 'extreme' | 'severe' | 'moderate' | 'minor' | 'unknown'

export interface WeatherAlert {
  id: string
  event: string
  headline: string | null
  description: string | null
  instruction: string | null
  severity: AlertSeverity
  urgency: string | null
  certainty: string | null
  effective: string | null
  onset: string | null
  expires: string | null
  ends: string | null
  sender: string | null
  areaDescription: string | null
  /** Link to the official alert. */
  url: string | null
}

export interface AlertsResult {
  supported: boolean
  status: 'ok' | 'unavailable'
  alerts: WeatherAlert[]
  source: DataSource
  fetchedAt: string
}

export interface AirQuality {
  kind: DataKind
  time: string
  usAqi: number | null
  europeanAqi: number | null
  /** Concentrations in µg/m³. */
  pm25: number | null
  pm10: number | null
  ozone: number | null
  nitrogenDioxide: number | null
  sulphurDioxide: number | null
  carbonMonoxide: number | null
  /** Hourly index for the next 24 hours (instantaneous at `time`). */
  hourly: AirQualityHour[]
  source: DataSource
  fetchedAt: string
}

export interface AirQualityHour {
  time: string
  usAqi: number | null
}

/** Compass octant, for telling someone where to look. */
export type SkyDirection = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'

interface SkyEventBase {
  /** When to look: the best moment to be outside for it. */
  time: string
  /** Span during which it can be seen from the location. */
  start: string
  end: string
}

export interface LunarEclipseEvent extends SkyEventBase {
  kind: 'lunar-eclipse'
  type: 'partial' | 'total'
  /** Totality, for a total eclipse. */
  totalStart: string | null
  totalEnd: string | null
  /** Fraction of the Moon's disc inside the Earth's umbra at the peak, 0–1. */
  obscuration: number
}

export interface SolarEclipseEvent extends SkyEventBase {
  kind: 'solar-eclipse'
  /** What this location sees, which may be less than the eclipse's best. */
  type: 'partial' | 'annular' | 'total'
  /** Fraction of the Sun's disc covered at the local peak, 0–1. Null when the Sun is down then. */
  obscuration: number | null
}

export interface FullMoonEvent extends SkyEventBase {
  kind: 'full-moon'
  /** Instant of full phase. */
  fullAt: string
  /** Full while near its closest point to the Earth. */
  supermoon: boolean
}

export interface MeteorShowerEvent extends SkyEventBase {
  kind: 'meteor-shower'
  name: string
  /** Predicted maximum. */
  peak: string
  /** Zenithal hourly rate: meteors per hour under a perfectly dark sky with the radiant overhead. */
  zenithalHourlyRate: number
  /** Illuminated fraction of the Moon at `time` when it is above the horizon then, else 0. */
  moonlight: number
}

export interface ConjunctionEvent extends SkyEventBase {
  kind: 'conjunction'
  /** Display names, brightest first. */
  bodies: [string, string]
  /** Angular separation at `time`, degrees. */
  separation: number
  direction: SkyDirection
  when: 'evening' | 'morning'
}

export interface AuroraEvent extends SkyEventBase {
  kind: 'aurora'
  /** Highest planetary K index forecast inside the span. */
  kp: number
  hemisphere: 'north' | 'south'
}

export interface SpaceStationPassEvent extends SkyEventBase {
  kind: 'space-station'
  /** Highest point above the horizon, degrees. */
  maxElevation: number
  from: SkyDirection
  to: SkyDirection
}

/** Something worth looking up for, already narrowed to what this location can see. */
export type SkyEvent
  = | LunarEclipseEvent
    | SolarEclipseEvent
    | FullMoonEvent
    | MeteorShowerEvent
    | ConjunctionEvent
    | AuroraEvent
    | SpaceStationPassEvent

export interface SkyResult {
  /** Sorted by `time`. Covers roughly the next two days. */
  events: SkyEvent[]
  /** Layers that could not be loaded; the others are still listed. */
  unavailable: ('aurora' | 'space-station')[]
  sources: DataSource[]
  fetchedAt: string
}

export interface RadarFrame {
  /** `observed` = radar measurement; `forecast` = model simulation. Never mixed in one loop. */
  kind: 'observed' | 'forecast'
  /**
   * Valid time: when the scan was taken, or the time a simulation shows. Null for forecast frames
   * when the model run's start time could not be read.
   */
  time: string | null
  /** Minutes after the model run, for forecast frames. */
  leadMinutes: number | null
  /** XYZ raster tile template. */
  tileUrl: string
}

export interface RadarFrameSet {
  observed: RadarFrame[]
  forecast: RadarFrame[]
  /** Start of the model run the forecast frames come from; null when it could not be read. */
  forecastRun: string | null
  /** Caveat to show with the forecast frames. */
  forecastNote: string | null
  observedSource: DataSource
  forecastSource: DataSource
  /** [west, south, east, north] */
  coverage: [number, number, number, number]
  fetchedAt: string
}

/** GeoJSON outline of a warned area: longitude, latitude pairs. */
export type WarningGeometry
  = | { type: 'Polygon', coordinates: [number, number][][] }
    | { type: 'MultiPolygon', coordinates: [number, number][][][] }

/** What a warning is for, which decides how it is drawn. */
export type WarningKind = 'tornado' | 'severe-thunderstorm' | 'flood' | 'winter' | 'other'

/** A National Weather Service warning drawn as the area it covers (a storm-based warning). */
export interface RadarWarning {
  id: string
  event: string
  kind: WarningKind
  severity: AlertSeverity
  headline: string | null
  areaDescription: string | null
  sender: string | null
  expires: string | null
  geometry: WarningGeometry
}

export interface RadarWarningsResult {
  status: 'ok' | 'unavailable'
  warnings: RadarWarning[]
  source: DataSource
  fetchedAt: string
}

/** Which product a news item is, which decides its icon and wording. */
export type NewsKind
  = | 'area-discussion'
    | 'hazardous-outlook'
    | 'short-range'
    | 'extended-range'
    | 'convective-outlook'
    | 'mesoscale-discussion'
    | 'long-range'
    | 'tropical-outlook'
    | 'tropical-storm'
    | 'space-weather'

/**
 * One product written by forecasters at a NOAA office, in a form a feed can show: a few lines
 * taken from its text, with the full text a click away.
 */
export interface NewsItem {
  /** The agency's id for the product. */
  id: string
  kind: NewsKind
  /** Center or office that wrote it, e.g. `Storm Prediction Center`. */
  agency: string
  title: string
  /** The product's own one-line framing, where it has one (a risk level, what a discussion concerns). */
  tag: string | null
  /** Headline or area the product is about. */
  headline: string | null
  /** Key points, in the product's words. */
  points: string[]
  /** A paragraph from the product, in its words. */
  summary: string | null
  issued: string
  /** Id of the full text on this site (`/news/product/{id}`); null when it has none. */
  productId: string | null
  /** The product on the agency's own site. */
  url: string
}

export interface NationalNews {
  items: NewsItem[]
  /** Feeds that could not be loaded; the others are still listed. */
  unavailable: string[]
  /** No tropical cyclone is active (false while one is, or when that could not be checked). */
  tropicsQuiet: boolean
  sources: DataSource[]
  fetchedAt: string
}

export interface LocalNews {
  /** False when the place is outside the National Weather Service's area. */
  supported: boolean
  status: 'ok' | 'unavailable'
  /** Three-letter id of the forecast office, e.g. `LOT`. */
  office: string | null
  /** As the office signs its products, e.g. `National Weather Service Chicago/Romeoville, IL`. */
  officeName: string | null
  items: NewsItem[]
  fetchedAt: string
}

/** The full text of a product. */
export interface NewsProduct {
  id: string
  code: string
  name: string
  /** Issuing office or center, e.g. `KLOT`. */
  office: string | null
  issued: string
  /** The text as written, less the transmission header. */
  text: string
  /** The product on the agency's own site. */
  url: string
}

/** Error payload returned in `data` by every API route. */
export interface ApiErrorData {
  code: 'invalid_input' | 'not_found' | 'unsupported_region' | 'upstream_unavailable' | 'upstream_timeout' | 'rate_limited' | 'internal'
  retryable: boolean
}
