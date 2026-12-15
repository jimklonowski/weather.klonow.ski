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
- [x] Light and dark themes
- [~] Responsive from phone to desktop — Today checked at 390 px and 1440 px; Hourly, 10 Day and Radar
  checked at 1440 px only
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
- [x] 10 Day: per-day rows with expandable detail
- [x] Observed-vs-model labelling on current conditions
- [~] NWS alerts banner and detail — the "none", "checking" and "unavailable" states are verified; no
  alert was active for the test locations, so the alert rows and detail dialog have not been seen
  with live data (the normalizer is unit-tested)
- [x] Alerts re-checked from the browser every 2 minutes
- [x] Data freshness indicators ("updated … ago")
- [~] Loading, empty, error and unsupported-region states — 404 page and unsupported regions verified;
  the inline "forecast could not be loaded" card has not been triggered

### Preferences

- [x] Units (temperature, wind, pressure, precipitation, distance) with US / metric presets
- [x] 12 / 24-hour clock
- [x] Persisted locally, applied during SSR
- [~] Settings panel — the stored settings are verified end to end; the panel itself has not been
  driven by hand

### Tests

- [x] API normalization (Open-Meteo forecast, geocoding, air quality; NWS alerts, observations, stations; IEM radar frames)
- [x] Unit conversions
- [x] Time zones, including daylight-saving changes
- [x] Forecast transformations
- [x] Location tokens, condition mapping, cache freshness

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
  verified; the playback controls have not been driven by hand
- [~] HRRR simulated reflectivity as a separate, labelled mode — tile layers verified to exist; the
  mode has not been viewed in a browser. Frames are labelled by lead time because the provider does
  not publish the model run time
- [~] Location marker; coverage notice outside the contiguous US — marker verified, notice not viewed
- [ ] Alert polygons on the map
- [x] Reflectivity legend

## P3 — Depth pages

- [ ] Air Quality page (pollutants, hourly AQI forecast)
- [ ] Astronomy page (sun, moon, twilight)
- [ ] Alert detail pages with their own URLs
- [ ] Reverse geocoding outside the US (needs an additional provider)
- [ ] Precipitation "next hour" summary

## P4 — Analysis and news

- [ ] Historical weather (archive API)
- [ ] Forecast model comparison
- [~] News: aggregated official products (NWS headlines, forecast discussions, SPC / NHC outlooks) —
  placeholder page linking to the official sources
- [ ] Installable PWA / offline last forecast
