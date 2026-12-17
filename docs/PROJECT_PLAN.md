# Project plan

A fast, privacy-friendly weather site for `weather.klonow.ski`: the familiar Today / Hourly / 10 Day /
Radar / News shape of the big weather sites, with no ads, popups, tracking or accounts.

Companion documents: [ARCHITECTURE.md](ARCHITECTURE.md) (how it is built) and
[FEATURE_CHECKLIST.md](FEATURE_CHECKLIST.md) (what is done, in priority order).

**Status:** phases 0 to 2 are built, with storm-based warning outlines on the radar map. Phase 3 has
not been started. From phase 4 the News page is built (a feed of official products); historical
weather and model comparison are not.

## Goals

- **Answer "what's the weather" in one screen.** Current conditions, the next hours, the next ten days.
- **Be honest about the data.** Say whether a number was observed at a station or estimated by a model,
  who produced it, and how old it is.
- **Be fast.** Forecast pages are server-rendered; upstream responses are cached; maps load only on the
  pages that need them.
- **Respect the visitor.** No account, no analytics, no third-party scripts. Preferences stay in the
  browser.
- **Stay provider-agnostic.** UI code only ever sees normalized types; each upstream sits behind an adapter.

## Non-goals

- Replacing official emergency alerting. Alerts are shown as a convenience with a link to the issuing
  office; the site says so on every page.
- Accounts, sync between devices, push notifications.
- A database. Everything is derived from upstream APIs plus a cache of their responses (Workers KV).

## Phases

Each phase ends in something usable. Later phases do not start until the one before is solid.

### Phase 0 — Foundations

Project setup, the normalized data model, unit/time utilities and their tests. Nothing visible, but
everything after depends on it.

- Dependencies, lint, typecheck, test runner, CI.
- `shared/types` normalized interfaces; `shared/utils` for units, time zones, conditions, forecast transforms.
- Server plumbing: upstream HTTP helper (timeout, retry, user agent), cache helper, input validation,
  error normalization.

### Phase 1 — Core forecast experience

The part that has to be excellent before anything else is built.

- Provider adapters: Open-Meteo forecast, geocoding and air quality; NWS alerts and station observations.
- API routes with validation, caching and error handling.
- App shell: header with search, saved locations and settings; primary navigation; footer with attribution.
- Location search with autocomplete, browser geolocation, recent searches and favorites.
- Today, Hourly and 10 Day pages, shareable by URL.
- NWS alerts for US locations; observed-vs-model labelling; freshness indicators.
- Preferences (units, time format, theme) persisted locally.
- Deployment to Cloudflare Workers: wrangler config, KV-backed cache, per-IP rate limiting on the API.

### Phase 2 — Radar

- MapLibre map on OpenFreeMap vector basemap.
- Observed NEXRAD composite loop (IEM), with playback controls.
- HRRR simulated reflectivity as a separate, clearly labelled "forecast" mode — never blended into the
  observed loop.

### Phase 3 — Depth pages

- Air Quality page (pollutant breakdown, hourly AQI forecast).
- Astronomy (sun and moon times, phase, twilight).
- Alert detail pages and alert polygons on the radar map.

### Phase 4 — Analysis and news

- Historical weather (Open-Meteo archive API): this day in past years, monthly normals.
- Forecast model comparison (GFS / ECMWF / ICON / HRRR side by side).
- News: curated feed of official products (NWS headlines, area forecast discussions, SPC/NHC outlooks).

## Quality bar

- `pnpm check` (lint, typecheck, tests) passes before every merge; CI runs the same.
- Unit tests cover provider normalization, unit conversion, time-zone handling and forecast transforms.
- Every page works with JavaScript disabled for its forecast content (SSR), at phone width, in light and
  dark themes, and by keyboard.
- Upstream failure never produces a blank page: stale data is served with its age, or a clear error with
  a retry.

## Risks and how they are handled

| Risk | Handling |
| --- | --- |
| Open-Meteo free tier is for non-commercial use and rate-limited per IP (10,000 calls/day). Workers share outbound IPs with other Cloudflare customers, so the limit can be hit through no fault of this site | Server-side cache keyed on rounded coordinates; one upstream call serves every visitor near a point for 10 minutes, and stale data is served for up to 2 hours if a refresh is refused. A commercial key can be added through config without code changes. |
| NWS API is US-only and occasionally slow or down | Alerts and observations are optional layers: a coarse bounds check skips non-US points, and failures degrade to "unavailable" without affecting the forecast. |
| The NWS alerts API takes about 3 seconds on a first request for a point, longer than a page should wait | The page renders without waiting past its budget; the browser then fetches alerts itself and re-checks every 2 minutes. The banner says "checking" until an answer arrives. |
| Abuse of the public API routes | Workers rate limiting, 120 requests per minute per IP, on `/api/*`. |
| NWS requires an identifying `User-Agent` | Configured through `NUXT_UPSTREAM_USER_AGENT`; set it to the site and a contact address in production. |
| Station observations can be stale or partly empty | An observation is used only when it is recent and has a temperature; anything it lacks is filled from the model and marked as estimated. |
| Radar tiles only cover the contiguous US | The radar page states its coverage; forecast pages do not depend on it. |
| Workers have no filesystem and no memory that outlives a request | The cache lives in Workers KV through Nitro's storage layer, background refreshes are registered with `waitUntil`, and nothing depends on Node-only APIs. The build is checked in the Workers runtime with `pnpm preview`. |

## Decisions

- **Cloudflare Workers** is the deployment target, like the sibling site. This replaces the Docker
  target in the original requirements. The server code only uses Nitro's portable storage API, so
  moving to Node would mean changing the Nitro preset and the cache driver, not the application.
- **Metric, UTC on the wire.** The API returns SI-ish metric values and ISO-8601 UTC timestamps; the
  client converts units and formats times in the location's time zone. Caches are therefore
  unit-independent.
- **Location lives in the URL.** `/today/chicago-illinois-us-g4887398` or `/today/41.85,-87.65`; every
  location page can be shared or bookmarked.
- **Preferences in a cookie, lists in localStorage.** Units and time format affect server-rendered HTML, so
  they travel in a first-party cookie; favorites and recent searches are client-only.
- **ECharts** (via `nuxt-echarts`) for charts, **MapLibre GL** for maps, **Meteocons** for weather icons,
  **Lucide** for UI icons.
- **Alerts are refreshed by the browser**, not only by the server render, because they are the one
  layer where a few minutes of staleness matters.
