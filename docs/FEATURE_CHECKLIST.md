# Feature checklist

Ordered by priority. Work top to bottom; do not start a tier until the one above it is done.
`[x]` done and verified · `[~]` partly done (note says what is missing) · `[ ]` not started.

"Verified" means checked against the running app: API responses, server-rendered pages, the production
build in the Workers runtime, and screenshots from a headless browser. Items that are built but were
only checked by lint, types and unit tests are marked `[~]` with a note.

## P0 — Foundations

- [x] Nuxt 4 + Nuxt UI 4 + TypeScript + pnpm project, lint and typecheck clean
- [x] Pinia, VueUse, Zod, ECharts, MapLibre, Meteocons, Lucide installed
- [x] Normalized TypeScript interfaces (`shared/types/weather.ts`)
- [x] Unit conversion and formatting utilities
- [x] Time-zone utilities (format in the location's zone, local date keys)
- [x] Condition mapping (WMO code / NWS text → neutral condition → label + icon)
- [x] Upstream fetch helper (timeout, retry, user agent) and error normalization
- [x] Cache helper with stale-while-revalidate
- [~] Vitest set up; `pnpm check` runs lint + typecheck + tests; CI runs it — the workflow is written
  but has not run yet (no pushes so far)

## P1 — Core forecast experience

### Data

- [x] Open-Meteo forecast adapter (current, hourly, daily)
- [x] Open-Meteo geocoding adapter (search, lookup by id)
- [x] Open-Meteo air quality adapter
- [x] NWS alerts adapter (US), unsupported regions handled
- [x] NWS station observation adapter (US), stale/empty reports rejected
- [x] API routes with validation, caching, error handling
- [x] One-request page bundle with a time budget for the optional layers
- [x] Health endpoint
- [~] Open-Meteo commercial endpoints when an API key is set — written, never run against a real key

### App shell

- [x] Persistent header: branding, prominent search, saved locations, settings
- [x] Primary navigation: Today, Hourly, 10 Day, Radar, News
- [x] Dark and paper modes (the suite's terminal look, from the base layer)
- [x] Responsive from phone to desktop — every page checked at 390 px and 1440 px, in both modes
- [x] Footer with source attribution and the emergency-alert notice

### Location

- [~] Search with autocomplete (city, postal code) — the API is verified; the dropdown has not been
  driven by hand in a browser
- [~] Browser geolocation — not exercised in a browser (needs a permission prompt)
- [~] Recent searches — not exercised in a browser
- [~] Favorites — not exercised in a browser
- [x] Shareable location URLs (`/{section}/{loc}`)
- [x] Home redirects to the last viewed location

### Pages

- [x] Today: current conditions, hourly strip, 10-day preview, detail metrics, air quality, sun
- [x] Hourly: per-hour rows grouped by local day, temperature and precipitation chart
- [x] Hour detail: selecting an hour, in the Hourly table or the strip on Today, opens feels like,
  precipitation chance and amount, wind and gusts, humidity and dew point, cloud cover, visibility,
  pressure and UV — opened in a browser at phone, tablet and desktop widths in the dark theme; not
  viewed in the paper theme or driven by keyboard
- [x] 10 Day: per-day rows with expandable detail
- [x] Observed-vs-model labelling on current conditions
- [~] NWS alerts banner and detail — the "none", "checking" and "unavailable" states are verified; no
  alert was active for the test locations, so the alert rows and detail dialog have not been seen
  with live data (the normalizer is unit-tested)
- [x] Alerts re-checked from the browser every 2 minutes
- [x] Data freshness indicators ("updated … ago")
- [~] Loading, empty, error and unsupported-region states — 404 page and unsupported regions verified;
  the inline "forecast could not be loaded" card has not been triggered

### Heads up

Short notes on the Today page, read from the forecast and labelled as not official.

- [x] Rule engine as a pure function of the normalized data (`shared/utils/headsup.ts`), worded in the
  visitor's units and clock, one note per kind, sorted by priority
- [x] Card on the Today page: top three notes, the rest behind "Show more" — checked at 390 px and
  1280 px, light and dark; the expand button has not been clicked in a browser
- [x] Rain starting and stopping, dry window, light showers; to the quarter hour where 15-minute data
  exists — seen with live data
- [~] Snow, freezing rain and thunderstorm notes — unit-tested; only "snow on a later day" has been seen
  with live data
- [x] Temperature drop and rise within the day, tomorrow against today, today against yesterday
- [~] First freeze, heat, strong wind, very high UV, dense fog, unhealthy air, early sunset —
  unit-tested; not all have come up at the test locations
- [x] Wind chill — seen with live data
- [~] Mild day, open the windows, dry weekend, large change later in the week — unit-tested; not seen
  with live data (it is December)
- [~] Notes dropped when an official alert covers the same hazard — unit-tested; no alert was active
  for the test locations
- [x] Yesterday's daily summary, 15-minute precipitation (North America and central Europe) and
  24 hours of AQI added to the Open-Meteo adapters

### Sky events

- [x] `/api/weather/sky` and the `sky` layer of the page bundle, run in the Workers runtime
- [~] Lunar and solar eclipses, full moon and supermoon, meteor showers, planet conjunctions —
  unit-tested against known dates (2026 eclipses, December 2026 supermoon, Geminids, Perseids); none
  fell inside the 48-hour window during testing, so their notes have not been seen on a live page
- [x] Northern and southern lights from the NOAA Kp forecast — seen with live data
- [x] Bright space station passes from CelesTrak elements — seen with live data; pass times have not
  been compared against another pass predictor
- [x] Sky notes take the cloud forecast into account
- [x] Kp forecast or orbit unavailable: the rest of the sky layer is still returned

Not built: pollen, and a one-line heads-up on each saved place on the landing page.

### Preferences

- [x] Units (temperature, wind, pressure, precipitation, distance) with US / metric presets
- [x] 12 / 24-hour clock
- [x] Persisted locally, applied during SSR
- [~] Settings panel — the stored settings are verified end to end; the panel itself has not been
  driven by hand

### Tests

- [x] API normalization (Open-Meteo forecast, geocoding, air quality; NWS alerts, warning polygons,
  observations, stations; IEM radar frames and HRRR run time)
- [x] Official product parsing (forecast discussions, outlooks, mesoscale discussions, tropical
  outlooks), NHC storms, SWPC alerts
- [x] Radar palette, faint-echo filter and legend
- [x] Unit conversions
- [x] Time zones, including daylight-saving changes
- [x] Forecast transformations
- [x] Location tokens, condition mapping, cache freshness
- [x] Heads-up rules (when each fires and when it stays quiet)
- [x] Precipitation: 15-minute intensity and timing, spells of rain and snow with their totals
- [x] Sky events, Kp forecast and orbital element normalization, space station passes

### Delivery

- [x] Cloudflare Workers build (`wrangler.jsonc`, KV cache, rate limiting), run locally in the Workers runtime
- [x] Local HTTPS development on a custom hostname
- [x] README: setup, configuration, deployment, attribution
- [x] First deploy
- [ ] Custom domain attached to the Worker
- [ ] `NUXT_UPSTREAM_USER_AGENT` set on the Worker (`/api/health` reports `upstreamIdentified`)

## P2 — Radar

- [x] MapLibre map on OpenFreeMap basemap (client-only)
- [~] Observed NEXRAD composite loop with play / pause / scrub — the map and latest frame are
  verified; the playback controls have not been driven by hand. Playback waits for unloaded frames
  (up to six ticks) and the status line counts frames as they load; unit-level only
- [x] HRRR simulated reflectivity as a separate, labelled mode — viewed in a browser. Frames are
  pinned to one model run (read from IEM's HRRR metadata), labelled with the clock time they
  forecast, and the notice names the run's start time
- [~] Location marker; coverage notice outside the contiguous US — marker verified, notice not viewed
- [~] Storm-based warning polygons on the map (tornado, severe thunderstorm, flood, snow squall and
  others), refreshed every two minutes, with a toggle — outlines seen with live flood warnings; the
  click-for-details card has not been driven by hand
- [x] Reflectivity legend — matches the IEM tile palette, so every colour on the map appears in it
- [x] Clear-air returns under 5 dBZ (insects, birds, ground clutter) filtered out in the browser —
  seen on the live map. Stronger fixed clutter such as wind farms is above the threshold and still
  shows

## P3 — Depth pages

- [ ] Air Quality page (pollutants, hourly AQI forecast)
- [ ] Astronomy page (sun, moon, twilight) — the sky events behind the heads-up notes are computed
  already; there is no page for them
- [ ] Official worded forecast on Today for US places (the NWS narrative for each period)
- [ ] Alert detail pages with their own URLs
- [ ] Reverse geocoding outside the US (needs an additional provider)
- [x] Precipitation over the next three hours on Today, in 15-minute bars graded light, moderate and
  heavy, with a sentence on when it starts or ends and what it adds up to — seen with live rain
  and live snow. Shown only when something is expected, and only where the forecast has real
  15-minute data (North America, central Europe). A chart holding both rain and snow bars has not
  come up
- [x] "Rain and snow ahead" on 10 Day: each likely spell in the forecast with when it falls, its
  total and its highest chance, linked to that day's hours — seen with live rain, snow and a
  rain-and-snow mix. Freezing rain, thunderstorms and a spell running past the end of the forecast
  are unit-tested and have not come up
- [x] Rain and snow told apart wherever an amount is shown (hour detail, 10 Day detail), and
  amounts in the Hourly table at phone width — seen with live data; the table measured for
  overflow from 360 to 1440 px. The amount added to the hourly chart's tooltip has not been viewed

## P4 — Analysis and news

- [ ] Historical weather (archive API)
- [ ] Forecast model comparison
- [x] News: national feed from official products — WPC short- and extended-range discussions, SPC
  day 1 and day 2 outlooks, CPC 6–10 / 8–14 day outlook, SWPC space weather alerts — seen with live
  data. SPC mesoscale discussions appear only while one is in effect; unit-tested, not seen live
- [x] News: local forecast office discussion (key messages) and hazardous weather outlook for the
  chosen place — seen with live data; places outside the US get a note instead
- [x] News: full product text on its own page (`/news/product/{id}`) — seen with live data
- [~] News: NHC active storms and tropical weather outlooks — unit-tested against the documented
  shapes; the tropics were quiet (off-season) during testing, so neither has been seen live
- [ ] Installable PWA / offline last forecast
