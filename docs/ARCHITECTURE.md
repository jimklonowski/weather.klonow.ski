# Architecture

Nuxt 4 application on Cloudflare Workers: server-rendered Vue pages on top of Nitro server routes that
adapt third-party weather APIs into one normalized data model.

```
Browser ── pages / components ── composables ──► /api/* (Nitro)
                                                   │
                                     validation ─► cache ─► provider adapter ─► upstream API
                                                              (normalize)
```

## Layout

```
app/
  assets/css/main.css      Imports the base layer's theme; MapLibre control styles
  components/              Presentational components; take normalized types as props
  composables/             Data fetching and formatting bound to user preferences
  layouts/default.vue      Header, primary navigation, footer
  pages/                   index, today/[loc], hourly/[loc], tenday/[loc], radar/[[loc]],
                           news/[[loc]], news/product/[id]
  stores/                  Pinia: settings (cookie), locations (localStorage)
  utils/mapTheme.ts        Recolors the base map's style from the theme tokens
  utils/radarTiles.ts      MapLibre protocol that drops clear-air returns from radar tiles
server/
  api/                     HTTP surface; thin: validate → cached provider call → respond
  providers/               One folder per upstream; `normalize.ts` is pure and unit-tested
  utils/                   upstream fetch, cache helper, validation, error mapping
shared/
  types/                   Normalized interfaces used by both server and app
  utils/                   Units, time zones, conditions, forecast transforms, location tokens,
                           heads-up rules
  middleware/              Rate limiting for /api/*
tests/                     Vitest unit tests + trimmed upstream fixtures
docs/                      This folder
```

`shared/` is auto-imported on both sides by Nuxt 4. Code in `shared/` and in `server/providers/**/normalize.ts`
has no framework dependencies, which is what makes it testable without booting Nuxt.

## Normalized data model

Defined in [`shared/types/weather.ts`](../shared/types/weather.ts). The rule: **no component, store or
composable may import a provider type or read a provider field name.**

| Type | Meaning |
| --- | --- |
| `WeatherLocation` | A place: id (URL token), name, region, country, coordinates, IANA time zone |
| `CurrentConditions` | Conditions "now", with `kind: 'observation' \| 'model'`, a timestamp and a source |
| `HourlyForecast` / `DailyForecast` | Forecast steps. Hourly starts at the current local day; daily starts with yesterday, for comparison |
| `MinutelyPrecipitation` | Precipitation and snowfall in 15-minute steps for the next 4 hours, only where a model resolves it |
| `Forecast` | Bundle of current (model) + hourly + daily + minutely for a point, with time zone and source |
| `Observation` | A station report (NWS), with station identity and distance |
| `WeatherAlert` / `AlertsResult` | Official alerts and whether the region is supported |
| `AirQuality` | AQI and pollutant concentrations (modelled), with the next 24 hours of AQI |
| `SkyEvent` / `SkyResult` | What is visible in the sky over the next 48 hours: eclipses, full moon, meteor showers, conjunctions, aurora, space station passes |
| `RadarFrame` / `RadarFrameSet` | Tile layers in time order, each `kind: 'observed' \| 'forecast'`, with the valid time and, for the simulation, the model run |
| `RadarWarning` / `RadarWarningsResult` | Storm-based warnings nationwide, with their outlines |
| `NewsItem` / `NationalNews` / `LocalNews` | Forecasters' products as feed items: agency, title, tag, headline, key points and a paragraph, all quoted |
| `NewsProduct` | The full text of one product |
| `DataSource` | Attribution: provider name, URL, license |

Conventions on the wire:

- **Units are fixed:** °C, km/h, hPa, mm (rain) / cm (snow), metres, percent. Conversion happens at
  display time (`shared/utils/units.ts`).
- **Timestamps are ISO-8601 UTC strings.** A forecast also carries the location's IANA `timezone`; display
  code formats with `Intl.DateTimeFormat({ timeZone })` (`shared/utils/time.ts`). Daily entries
  additionally carry the local calendar `date` (`YYYY-MM-DD`), because "which day" is a property of the
  location, not of UTC.
- **Missing values are `null`**, never `0` or a sentinel. Components render an em dash.
- **Conditions are a provider-neutral enum** (`ConditionCode`); WMO codes and NWS text are mapped into it
  by the adapters.
- **Precipitation is backward-looking.** An hourly step's precipitation, snowfall and probability
  describe the hour *ending* at its `time`, and a 15-minute step the quarter hour ending at its `time`,
  as Open-Meteo reports them. Temperature, wind and the rest are the values at `time`.

## Providers

Each adapter implements an interface from `server/providers/types.ts` and is registered in
`server/providers/index.ts`. Swapping a provider means writing a new adapter and changing the registry.

| Capability | Provider | Notes |
| --- | --- | --- |
| Forecast (current, hourly, daily) | Open-Meteo Forecast API | Global. Model output, including "current" |
| Geocoding | Open-Meteo Geocoding API | Name and postal-code search; lookup by id |
| 15-minute precipitation | Open-Meteo Forecast API (`minutely_15`) | Requested only for North America and central Europe, where a model resolves it; elsewhere it would be interpolated hourly data |
| Air quality | Open-Meteo Air Quality API | CAMS model |
| Sun, moon and planets | Astronomy Engine (library) | Computed in the Worker, no upstream |
| Geomagnetic forecast | NOAA SWPC planetary K-index forecast | Global; 3-hour steps, about 3 days ahead |
| Space station orbit | CelesTrak (OMM elements) | Passes computed in the Worker with satellite.js (SGP4) |
| Alerts | NOAA/NWS `api.weather.gov` | US only |
| Station observations | NOAA/NWS `api.weather.gov` | US only; nearest stations to the grid point |
| Reverse lookup of coordinates | NWS `points` (US) | Elsewhere the label is the coordinates |
| Observed radar | IEM NEXRAD composite tiles | Contiguous US |
| Simulated radar | IEM HRRR reflectivity tiles | Model forecast; separate mode; pinned to the run IEM publishes |
| Warning outlines | NOAA/NWS `api.weather.gov` active alerts | Storm-based warnings only (they carry a polygon) |
| Forecast discussions and outlooks | NOAA/NWS `api.weather.gov` products | WPC, SPC and CPC nationally; the forecast office's AFD and HWO for a US point |
| Tropical cyclones | NHC `CurrentStorms.json`; NHC outlooks via `api.weather.gov` | Outlooks only in season |
| Space weather messages | NOAA SWPC `alerts.json` | Only those reaching the NOAA G, S or R scales |
| Basemap | OpenFreeMap | Vector tiles, loaded by the browser |

### Observed versus modelled

Open-Meteo's "current" block is model output, not a measurement. For US points the server also asks NWS
for the latest report from nearby stations. The Today page shows the station report when it is recent
(under two hours) and has a temperature, labelled **Observed** with the station and time; any field the
station did not report is filled from the model and marked as estimated. Otherwise it shows the model
value labelled **Model estimate**. The two are never silently mixed.

Radar follows the same rule: the observed loop and the HRRR simulation are separate modes with different
labels and never share a timeline.

### Radar imagery

Both radar modes arrive as PNG tiles painted with IEM's 8-bit "N0Q" palette: 255 colors for -32 to
95 dBZ in half-dBZ steps, each color used for exactly one value (`shared/utils/radar.ts`). Two things
follow from that:

- **The legend is drawn from the palette itself**, so the key cannot disagree with the map.
- **Clear-air returns are removed in the browser.** Everything under 5 dBZ (insects, birds, ground
  clutter round each radar) is the grey, olive and beige speckle that is not weather. MapLibre loads the
  tiles through a protocol of the app's own (`app/utils/radarTiles.ts`) that makes those pixels
  transparent before the tile is drawn. A color outside the palette is left alone, so an unexpected tile
  shows as it came.

HRRR runs reach IEM two to three hours after they start. The run time IEM publishes
(`refd_0000.json`) turns each lead time into the clock time it shows; the frames start at the step in
progress (earlier ones have passed), run half-hourly for three hours and hourly to the end of the run, and
their tiles are addressed by run so a newer run cannot swap imagery under a label. Without the run time
the frames fall back to "+lead" labels and the newest run.

### News

The News page quotes NOAA's forecasters; nothing on it is written by this site.
`server/providers/nws/products.ts` reads each center's own conventions and returns lines from the
product, unedited:

| Product | What the item shows |
| --- | --- |
| WPC short-range and extended discussions | The `...headline...` paragraphs, then the first paragraph of prose |
| SPC Day 1 and Day 2 outlooks | The risk line, its level ("Slight risk") and the `...SUMMARY...` |
| SPC mesoscale discussions | Area affected, what it concerns, summary; only while valid |
| CPC 6–10 and 8–14 day discussion | The two periods and the paragraph on temperature |
| NHC tropical weather outlooks | Each disturbance's seven-day formation chance, or the "not expected" line |
| Forecast office AFD | Its `.KEY MESSAGES...` bullets, or the opening of its synopsis or discussion |
| Forecast office HWO | Today and tonight, and the days after, when issued in the last 30 hours |
| NHC active storms, SWPC messages | Name and latest advisory; title, level by day and comment |

When a product does not follow its convention the item carries less, never a guess. Each NWS product
has a full-text page (`/news/product/{id}`) with the transmission header removed; only the product
types listed above are served there. Each national feed is optional: one that fails is named in
`unavailable` and the rest are shown.

### Sky events

`server/providers/astronomy/` is pure code: given a point, a time and (optionally) a Kp forecast and
the space station's orbital elements, `skyEvents` returns what can be seen in the next 48 hours.

| Event | Reported when |
| --- | --- |
| Lunar eclipse | Partial or total (penumbral ones are skipped), while the Moon is at least 3° up |
| Solar eclipse | At least 2% of the Sun is covered at this point |
| Full moon | Pinned to the nearest moonrise; "supermoon" when closer than 360,000 km |
| Meteor shower | A night within 14 hours of the peak of one of nine major showers, radiant reaching 20° |
| Conjunction | Two planets within 2°, or the Moon within 5° of Venus or Jupiter, both at least 7° up in twilight or dark |
| Aurora | Forecast Kp reaches the level at which the auroral oval's edge comes within 2° of the point's geomagnetic latitude, during darkness |
| Space station | A sunlit pass in a dark sky that climbs to at least 30° and lasts a minute or more |

The aurora rule is NOAA's rule of thumb (the oval's equatorward edge sits near 66° geomagnetic latitude
at Kp 0 and moves about 2° per Kp step); it is a "possible", not a promise. Whether the sky is clear
is decided later, by the heads-up rules, from the forecast's cloud cover. Passes are not computed from
orbital elements more than 10 days old.

## Heads-up notes

`shared/utils/headsup.ts` turns the normalized data into short notes for the Today page:
`buildHeadsUps(input, format)` takes the forecast, the current conditions shown in the hero, air
quality, active alerts, sky events and "now", and returns notes sorted by priority, at most one per
kind. It is pure, and it does the wording, so the text is in the visitor's units and clock format on
both the server render and the client.

| Group | Notes |
| --- | --- |
| Precipitation | Rain starting or stopping (to the quarter hour where 15-minute data exists and agrees with the hourly forecast), a dry window in a wet day, snow with amounts, freezing rain, thunderstorms |
| Temperature | A drop or rise of several degrees within the day, tomorrow or today against the day before, first freeze after a mild night, wind chill, heat |
| Other hazards | Strong gusts, very high UV, dense fog, unhealthy air |
| Good news | A mild dry day, a cool evening after a hot day (open the windows), a dry weekend |
| Looking ahead | A large change later in the week, snow on a named day, an early sunset |
| Sky | The events above, with a line on the cloud forecast. Under an overcast forecast eclipses are kept, with the caveat, and the rest are dropped |

Rules that keep it honest:

- **Not official.** The card is titled "Heads up" and says "Read from the forecast. Not official
  alerts." It is a separate component from the alert banner.
- **Official alerts win.** When an active NWS alert covers a hazard (`kindsCoveredByAlerts`), the
  matching note is dropped instead of repeating or contradicting it.
- **Thresholds are in one place** (`RULES`) and priorities in another (`PRIORITY`): ice, storms and
  snow first, sky events and the early sunset last. The page shows the top three and folds the rest
  behind "Show more".
- **Nothing is invented.** A note needs the data behind it; a missing layer means the note is absent.

Icons and colours per kind live in `app/components/HeadsUpList.vue`, because icon names have to appear
literally in a component for the icon bundler to include them.

## Precipitation

`shared/utils/precipitation.ts` holds what the site says about rain and snow beyond a percentage. It
is pure, and the heads-up notes use its test for a wet hour (`isWet`: likely, and more than a trace),
so the notes and the views below never disagree about whether it rains.

- **Rain and snow are separate figures.** The forecast carries `precipitation` (everything, as liquid),
  `rain` (the liquid part; the provider's rain and showers added) and `snowfall` (depth). Amounts are
  shown through `formatRainAndSnow`: a bare amount for rain, "snow" named for snow, both named when
  both fell. Liquid equivalent is never shown as if it were a depth of snow.
- **The next three hours** (`nowcast`, drawn by `PrecipitationNowcast.vue` on Today) takes the
  15-minute steps from the one in progress and grades each by its hourly rate: rain at 2.5 and
  7.6 mm/h, snow by depth at 1 and 2.5 cm/h, since snow is heavy at a rate of water that would be
  light rain. The scale gives light, moderate and heavy a third of the height each, so drizzle is
  still visible beside a downpour. It returns nothing when the steps hold less than 0.2 mm of water
  and 0.1 cm of snow, or when fewer than four steps are left ahead of "now"; the section is then
  absent. The bars are plain HTML, so the chart costs Today no charting library and renders on the
  server.
- **Spells in the days ahead** (`precipitationEvents`, drawn by `PrecipitationOutlook.vue` on 10 Day)
  groups the wet hours of the hourly forecast. Up to two dry hours inside a spell are a lull, not an
  ending. Each spell has its start and end, rain and snow totals, and highest hourly chance; it is
  rain, snow, or a mix when the smaller part holds at least 15% of the water, and freezing rain or
  thunderstorms are named over the amounts. Spells under 0.25 mm of rain and 0.1 cm of snow are left
  out. One already under way counts the hour in progress whole; one that reaches the end of the
  forecast is marked open and its total reads "at least".

## API routes

All routes are `GET`, return JSON, validate input with Zod, and respond with a normalized error shape
(`{ statusCode, statusMessage, data: { code, retryable } }`).

| Route | Returns | Cache (fresh / stale) |
| --- | --- | --- |
| `/api/weather/bundle?loc=` | `WeatherBundle`: location, forecast, observation, alerts, air quality, sky | per layer, as below |
| `/api/locations/search?q=` | `WeatherLocation[]` | 24 h / 7 d |
| `/api/locations/resolve?loc=` | `WeatherLocation` for a URL token | 30 d (ids), 7 d (coordinates) |
| `/api/weather/forecast?lat=&lon=` | `Forecast` | 10 min / 2 h |
| `/api/weather/observation?lat=&lon=` | `ObservationResult` | 5 min / 30 min |
| `/api/weather/alerts?lat=&lon=` | `AlertsResult` | 1 min / 2 min |
| `/api/weather/air-quality?lat=&lon=` | `AirQuality` | 30 min / 3 h |
| `/api/weather/sky?lat=&lon=` | `SkyResult` | 30 min / 3 h (Kp forecast 30 min / 6 h, orbit 6 h / 3 d) |
| `/api/radar/frames` | `RadarFrameSet` | 1 min / 5 min |
| `/api/radar/warnings` | `RadarWarningsResult` | 1 min / 2 min |
| `/api/news/national` | `NationalNews` | 5 min / 30 min |
| `/api/news/local?lat=&lon=` | `LocalNews` for the point's forecast office | 10 min / 1 h |
| `/api/news/products/{id}` | `NewsProduct` | 30 d (issued products never change) |
| `/api/health` | `{ status }` | none |

Location pages make one request, to the bundle route. The forecast is required; the other layers each
get 3.5 seconds and are returned as "unavailable" if they miss it, while the upstream call carries on
in the background and fills the cache for the next request.

The sky result is cached per point like the forecast. Its two upstream inputs are cached once for
everyone, since neither depends on the location, and each is optional: if the Kp forecast or the
orbit cannot be loaded, the result names it in `unavailable` and still carries the computed events.

The forecast request asks for one past day, which gives yesterday's daily summary for "warmer than
yesterday". Yesterday's hourly steps are dropped during normalization: nothing uses them, and they
would add about 8 kB to every page's payload.

### Caching

- `server/utils/cache.ts` is a small stale-while-revalidate cache on Nitro's `cache` storage mount: a
  request inside the fresh window is served from cache; inside the stale window it is served
  immediately while a refresh runs in the background (`event.waitUntil`, so it survives the response
  on Workers). If the refresh fails, the stale value keeps being served, so a short upstream outage
  is invisible apart from the "updated" time growing. Concurrent requests for one key share a single
  upstream call.
- Nitro's own `defineCachedFunction` is not used: with stale-while-revalidate it writes entries with
  no expiry, which on KV means keys that are never cleaned up. This cache writes every entry with a
  TTL (never under 60 seconds, the KV minimum).
- Cache keys round coordinates (2 decimals ≈ 1 km for forecasts, 3 for alerts) so nearby visitors share
  entries.
- Storage is Workers KV in production (binding `CACHE` in `wrangler.jsonc`) and Nitro's filesystem
  cache in development. A failed cache read or write is logged and treated as a miss.
- Responses also carry `Cache-Control` so the browser can absorb repeat requests.
- On the client, the bundle is reused for 5 minutes when moving between Today, Hourly and 10 Day, and
  refreshed every 10 minutes while a page stays open.

### Alerts

Alerts get tighter handling than the rest: nothing older than 3 minutes is served from cache, and the
browser does not rely on the server render alone. After load, `useLiveAlerts` fetches
`/api/weather/alerts` itself when the bundle has no alerts or old ones, then again every 2 minutes
while the tab is visible. Until the first answer arrives the banner reads "Checking for official
alerts", not "failed". A later failed check never hides alerts that were already loaded.

### Rate limiting

`server/middleware/rate-limit.ts` applies the Workers rate limiting binding `LIMIT_API` to `/api/*`:
120 requests per minute per client IP, answered with `429` and `Retry-After`. If the binding is
missing (local development) or errors, requests are let through.

### Failure handling

| Situation | Behaviour |
| --- | --- |
| Upstream timeout / 5xx | Retry once, then serve stale if available; otherwise `502`/`504` and the page shows an error card with retry |
| Upstream 4xx for a valid request (e.g. NWS "out of bounds") | Treated as "unsupported region", not an error |
| Location token cannot be resolved | `404` page with search |
| Optional layer fails or is slow (alerts, observation, air quality) | That section shows "unavailable"; the forecast still renders. Alerts are retried from the browser |
| Sky layer, Kp forecast or orbit unavailable | The notes that depend on it are left out; nothing else changes |
| Too many requests from one IP | `429` with `Retry-After` |
| Individual field missing | `null` → em dash |

## Rendering

- **SSR** for every forecast page: the HTML arrives with the numbers in it.
- **Client-only** for MapLibre (`RadarMap.client.vue`) and the ECharts canvas; both have server-rendered
  fallbacks/skeletons so layout does not shift.
- Units and clock format are read from a cookie during SSR, so the server renders the visitor's units and
  there is no hydration flash. The page `Vary`s on nothing else personal; HTML is not shared-cached.
- "Now"-relative text ("9 min ago") is computed from a single request-time clock on the server and
  re-ticked on the client after hydration.

## Routing and shareable URLs

`/{section}/{loc}` where section is `today`, `hourly`, `tenday`, `radar` or `news`. Radar and News also
work without a place (`/radar`, `/news`): the national view. A product's full text is at
`/news/product/{id}`, the id being api.weather.gov's.

`loc` is a self-describing token (`shared/utils/location.ts`):

- `chicago-illinois-us-g4887398` — a slug for humans plus the geocoder id (`g…`) that the server resolves.
  The slug is decorative; the id is authoritative.
- `41.85,-87.65` — raw coordinates (from geolocation or a map click).

Because the token carries everything needed to resolve the place, links work for anyone, with no session.

## Client state

| State | Where | Why |
| --- | --- | --- |
| Units, clock format | Cookie `wx-settings` (Pinia `settings` store) | Needed by SSR |
| Last viewed location | Cookie `wx-last` | Lets `/` redirect server-side |
| Favorites, recent searches | `localStorage` (Pinia `locations` store) | Client-only UI; no size pressure on cookies |
| Mode (dark or paper) | Cookie `suite-mode`, set by the base layer for every klonow.ski app | Needed by SSR; shared across the suite |

No personal data leaves the browser except the coordinates being looked up, which go to this site's own
API and from there (rounded, without any visitor identifier) to the upstream providers. A position from
"Use my location" is rounded to about 1 km before it is put in the URL or sent anywhere. Fonts and icons
are self-hosted at build time. The only third-party requests made by the browser are map tiles on the
Radar page (OpenFreeMap, IEM).

On the Radar page only the frame on screen is loaded until the visitor presses play or scrubs, so an
idle page asks the radar provider for one set of tiles, not a whole loop. Once playing, the loop waits
(up to three seconds) for a frame whose tiles are still loading instead of showing an empty map.

## Attribution and licensing

Rendered in the footer on every page and inline next to the data it applies to.

| Source | Terms | How it is credited |
| --- | --- | --- |
| Open-Meteo | CC BY 4.0; free tier non-commercial | "Weather data by Open-Meteo.com" with link |
| NOAA / NWS (incl. WPC, SPC, CPC products) | US public domain; identify the client with a `User-Agent` | Named as source of alerts, observations and discussions; each news item names its center and links its copy |
| NOAA NHC | US public domain | Named in the footer and on the News page |
| Iowa Environmental Mesonet | Free to use with credit | Named on the radar page |
| OpenFreeMap / OpenMapTiles / OpenStreetMap | ODbL data, attribution required | Map attribution control |
| Meteocons (Bas Milius) | MIT | Credits in README |
| NOAA SWPC | US public domain | Named in the footer |
| CelesTrak | Free to use | Named in the footer; fetched at most every 6 hours |
| Astronomy Engine, satellite.js | MIT | Footer and README |

The footer also carries the standing notice that the site is **not a replacement for official emergency
alerts**.

## Testing

Vitest, plain Node environment, no Nuxt runtime:

- `tests/units.test.ts` — conversions and formatting.
- `tests/time.test.ts` — time-zone formatting, local date keys, DST boundaries.
- `tests/forecast.test.ts` — transforms (upcoming hours, grouping by local day, ranges, merging observed and modelled).
- `tests/providers/*.test.ts` — each adapter's `normalize` against fixtures in the upstream's shape, including missing and null data.
- `tests/location.test.ts` — URL token encode/parse.
- `tests/conditions.test.ts` — WMO code and station text mapping, labels and icons.
- `tests/cache.test.ts` — fresh / stale / expired boundaries.
- `tests/mapTheme.test.ts` — the base map's recoloring: every color in the style becomes a theme token.
- `tests/headsup.test.ts` — every heads-up rule, both when it should fire and when it should stay quiet,
  plus ordering, units and suppression by official alerts.
- `tests/providers/astronomy.test.ts` — sky events against known dates (the eclipses of March and
  August 2026, the December 2026 supermoon, Geminids and Perseids), the aurora rule, the Kp and orbit
  normalizers, and space station passes from a recorded set of elements.

`pnpm check` runs lint, typecheck and tests.

## Deployment

Cloudflare Workers, built with Nitro's `cloudflare_module` preset. `wrangler.jsonc` declares the
static assets, the KV namespace behind the cache (`CACHE`) and the rate limiter (`LIMIT_API`); Nitro
merges it into the config it generates next to the build output.

- `pnpm preview` builds and runs the Worker locally in the real Workers runtime.
- `pnpm deploy` runs `pnpm check`, builds and deploys. The first deploy creates the Worker;
  `weather.klonow.ski` is then attached to it as a custom domain in the Cloudflare dashboard.
- The Worker uploads at about 1.3 MB gzipped. Astronomy Engine and satellite.js are in the server
  bundle only; satellite.js's optional WebAssembly build is not included.

Runtime configuration (all optional; set as Worker variables or secrets):

| Variable | Purpose |
| --- | --- |
| `NUXT_UPSTREAM_USER_AGENT` | Identifies the app to NWS and others. Set to the site name and a contact in production |
| `NUXT_OPEN_METEO_API_KEY` | Switches Open-Meteo calls to the commercial endpoint |
| `NUXT_PUBLIC_SITE_URL` | Canonical URL for meta tags |

Local development reads `DEV_HOST`, `DEV_TLS_CERT` and `DEV_TLS_KEY` from `.env` to serve on a custom
hostname over HTTPS; with none set, `pnpm dev` is plain http on localhost. See the README.
