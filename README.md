# weather.klonow.ski

A fast, ad-free weather site: current conditions, hour-by-hour and 10-day forecasts, radar and official
alerts, in the shape people already know from the big weather sites. No ads, no popups, no tracking, no
account.

> This site is not a replacement for official emergency alerts. For decisions that affect life or
> property, rely on [weather.gov](https://www.weather.gov/), NOAA Weather Radio and your local
> authorities.

## Screenshots

![Today: observed conditions, hourly strip, 10-day outlook and detail tiles](.github/screenshots/today.png)

| Hourly | 10 Day |
|---|---|
| ![Hourly forecast with temperature and precipitation chart](.github/screenshots/hourly.png) | ![10-day forecast with expandable days](.github/screenshots/tenday.png) |
| **Radar** | **Phone** |
| ![Observed NEXRAD radar loop on a MapLibre map](.github/screenshots/radar.png) | <img src=".github/screenshots/today-phone.png" alt="Today page at phone width, in paper mode" width="260"> |

## What it does

- **Today**: current conditions, the next 24 hours, a 10-day outlook, and tiles for wind, humidity,
  precipitation, visibility, pressure, UV, sun and air quality. When rain or snow is on the way, a
  chart of the next three hours in 15-minute steps shows when it starts, how hard it falls and when
  it ends (North America and central Europe).
- **Heads up**: short plain-language notes on the Today page, read from the forecast: when rain starts
  or stops, a sharp temperature drop, a first freeze, wind, UV, fog, poor air, a good evening to open
  the windows. Also what is worth looking up for in the next two nights: eclipses, a full moon, meteor
  showers, planets close together, northern lights and bright space station passes.
- **Hourly**: 10 days hour by hour, grouped by the location's own calendar days, with sunrise and
  sunset marked between the hours they fall in, and a 48-hour chart of temperature and chance of
  precipitation. Selecting an hour, here or in the strip on Today, opens the rest of what the forecast
  holds for it: gusts, dew point, cloud cover, visibility, pressure and more.
- **10 Day**: one row per day, each expanding to feels-like range, rain and snow amounts, wind, UV,
  sunrise and sunset. Above them, each likely spell of rain or snow in the forecast with when it
  falls and what it adds up to.
- **Radar**: an observed NEXRAD loop for the contiguous United States on a vector map, and, as a
  separate and clearly labelled mode, a simulated-reflectivity forecast from the HRRR model, shown at
  the clock times it forecasts. Clear-air returns (insects, birds, ground clutter) are removed from the
  imagery, the color key is drawn from the radar's own palette, and active storm-based warnings
  (tornado, severe thunderstorm, flood, snow squall) are outlined on the map.
- **News**: what NOAA's forecasters are writing, quoted rather than rewritten: the Weather Prediction
  Center's national headlines, the Storm Prediction Center's outlooks and mesoscale discussions, the
  Climate Prediction Center's two-week outlook, active tropical cyclones and space weather watches, and
  for a US place its forecast office's key messages. Each discussion's full text has its own page.
- **Alerts**: active National Weather Service alerts for US locations, re-checked every two minutes
  while a page is open.
- **Location search** with autocomplete, "use my location", recent places and favorites. Every location
  page has a shareable URL such as `/today/chicago-illinois-us-g4887398` or `/today/41.85,-87.65`.
- **Settings**: units (US or metric presets, or each unit on its own), 12 or 24 hour clock, and the
  dark or paper mode shared by every app on klonow.ski.

Three things it is careful about:

- **Official versus inferred.** Heads-up notes are this site's own reading of the forecast. They are
  labelled as such, kept apart from National Weather Service alerts, and dropped when an official alert
  already covers the same hazard.
- **Observed versus modelled.** For US locations the current conditions come from the nearest weather
  station when it has a recent report, labelled *Observed* with the station and time. Anything the
  station did not report is filled from the forecast model and marked *est.* Everywhere else the page
  says *Model estimate*. Radar observations and model simulations never share a timeline.
- **Time zones.** Every time on a page is in the location's time zone, including across daylight-saving
  changes, whatever zone the visitor or the server is in.

Air quality detail, an astronomy page, historical weather and forecast model comparison are planned
and not built. See [docs/FEATURE_CHECKLIST.md](docs/FEATURE_CHECKLIST.md).

## Privacy

- No analytics, no third-party scripts, no account.
- Units and clock format are kept in a first-party cookie (the server needs them to render the page);
  favorites and recent places stay in the browser's local storage.
- A position from "use my location" is rounded to about 1 km before it goes into the URL or to any
  provider.
- Fonts and icons are served by the site itself. The only third-party requests a browser makes are map
  and radar tiles on the Radar page.

## Data sources

| Source | Used for | Terms |
|---|---|---|
| [Open-Meteo](https://open-meteo.com/) | Forecast, air quality, place search | CC BY 4.0. The free API is for non-commercial use |
| [NOAA National Weather Service](https://www.weather.gov/) | Alerts, warning outlines and station observations (US); forecast discussions and outlooks from forecast offices, WPC, SPC and CPC | Public domain |
| [NOAA National Hurricane Center](https://www.nhc.noaa.gov/) | Active tropical cyclones | Public domain |
| [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/) | NEXRAD and HRRR radar tiles | Free with credit |
| [OpenFreeMap](https://openfreemap.org/) | Base map | © OpenMapTiles, data from OpenStreetMap contributors |
| [NOAA Space Weather Prediction Center](https://www.swpc.noaa.gov/) | Planetary K-index forecast, for northern lights; space weather watches and warnings | Public domain |
| [CelesTrak](https://celestrak.org/) | Orbital elements of the space station | Free to use |

Eclipses, moon phases, meteor shower nights and planet positions are computed on the server with
[Astronomy Engine](https://github.com/cosinekitty/astronomy) (MIT), and space station passes with
[satellite.js](https://github.com/shashwatak/satellite-js) (MIT). Meteor shower radiants and peak dates
follow the American Meteor Society's list of major showers.

Weather icons are [Meteocons](https://github.com/basmilius/weather-icons) by Bas Milius (MIT); interface
icons are [Lucide](https://lucide.dev/) (ISC).

## Stack

Nuxt 4, Nuxt UI 4 and Tailwind CSS 4, TypeScript, Pinia, VueUse, Zod, Apache ECharts, MapLibre GL JS,
Vitest. Deployed on Cloudflare Workers, with Workers KV as the cache and Workers rate limiting on the
API.

The theme, fonts, Nuxt UI setup, Workers preset, lint style and the shared components (`SuiteApp`,
`SuiteSwitcher`, `SuiteModeToggle`, `TuiHeader`, `TuiTabs`) come from the klonow.ski suite's base layer,
[`@klonowski/base`](https://github.com/jimklonowski/base.klonow.ski), installed from GitHub at the tag
in `package.json`. This app's accent is `ice`. Colors are only ever the layer's tokens, the chart and
the base map included, so every page follows both modes.

## Architecture

```
Browser ── pages / components ── composables ──► /api/* (Nitro on Workers)
                                                   │
                                     validation ─► cache ─► provider adapter ─► upstream API
                                                              (normalize)
```

- Each upstream sits behind an adapter in `server/providers/` that translates it into one normalized
  model (`shared/types/weather.ts`): metric units, ISO-8601 UTC timestamps, `null` for anything
  missing. Interface code never sees a provider's field names.
- Forecast pages are server-rendered from a single request; the map and the chart are client-only.
- Upstream responses are cached with stale-while-revalidate, keyed on rounded coordinates so nearby
  visitors share entries. A short upstream outage shows only as an older "updated" time.
- Station observations, alerts, air quality and sky events are optional layers: if one is slow or down,
  the page says so (or simply leaves that note out) and the forecast still renders.
- Heads-up notes are a pure function of the normalized data (`shared/utils/headsup.ts`), so every rule
  is unit-tested without a network.

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md).

## Development

Requires Node 22.22+ or 24 and pnpm.

```bash
pnpm install
pnpm dev          # http://localhost:3000
```

No API keys are needed. In development the cache is on the local filesystem.

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server with hot reload |
| `pnpm lint` | ESLint, including Tailwind class checks |
| `pnpm typecheck` | `vue-tsc` over app and server |
| `pnpm test` | Unit tests (Vitest): units, time zones, forecast transforms, provider normalization |
| `pnpm check` | Lint, typecheck and tests together |
| `pnpm preview` | Build, then run the Worker locally in the Workers runtime |

### Custom hostname and HTTPS

To serve the dev server on another hostname over HTTPS (for example one mapped to `127.0.0.1` in your
hosts file), mint a certificate with [mkcert](https://github.com/FiloSottile/mkcert) into `certs/`,
which is gitignored, and set these in `.env`:

```bash
DEV_HOST=local.example.com
DEV_TLS_CERT=./certs/local.example.com.pem
DEV_TLS_KEY=./certs/local.example.com-key.pem
```

With none of them set, `pnpm dev` is plain http on localhost.

### Working on the base layer

To take a new release of the layer, change the tag in `package.json` and run `pnpm install`. To work
on the layer and see it here, clone it beside this folder and link it:

```bash
pnpm link ../base.klonow.ski
pnpm dev
```

The link is one `overrides` line that pnpm adds to `pnpm-workspace.yaml`. Do not commit it: delete the
line and run `pnpm install` to go back to the released package.

## Configuration

All optional. Copy [.env.example](.env.example) to `.env` for local use; in production set them as
Worker variables or secrets.

| Variable | Purpose |
|---|---|
| `NUXT_UPSTREAM_USER_AGENT` | Sent to upstream APIs. The National Weather Service asks clients to identify themselves with an application name and a contact |
| `NUXT_OPEN_METEO_API_KEY` | Switches Open-Meteo calls to the commercial endpoints |
| `NUXT_PUBLIC_SITE_URL` | Canonical site URL for link metadata |

## Deploy

The target is Cloudflare Workers. [wrangler.jsonc](wrangler.jsonc) declares the Worker, its static
assets, the KV namespace used as the cache (`CACHE`) and the rate limiter (`LIMIT_API`).

To deploy your own copy:

1. Put your Cloudflare account id in `wrangler.jsonc`.
2. Create a KV namespace (`pnpm wrangler kv namespace create CACHE`) and put its id under
   `kv_namespaces`.
3. `pnpm wrangler login`, then `pnpm deploy`. This runs the checks, builds and deploys.
4. Attach your domain to the Worker under Settings → Domains & Routes.
5. Set `NUXT_UPSTREAM_USER_AGENT` on the Worker.

The ids in `wrangler.jsonc` identify resources; they are not credentials. Nothing secret is stored in
this repository.

## License

[MIT](LICENSE).
