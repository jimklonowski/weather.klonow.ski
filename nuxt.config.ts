// weather.klonow.ski. Everything shared with the rest of the suite (Nuxt UI, ESLint and VueUse,
// the terminal theme, fonts, the Cloudflare preset, the dev server's host and TLS, lint style)
// comes from the base layer, the @klonowski/base package (github.com/jimklonowski/base.klonow.ski);
// this file holds only what is the weather app's own.
import { CONDITION_ICONS } from './shared/utils/conditions'

export default defineNuxtConfig({
  extends: ['@klonowski/base'],

  modules: [
    '@pinia/nuxt',
    'nuxt-echarts'
  ],

  devtools: {
    enabled: true
  },

  app: {
    head: {
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ]
    }
  },

  // Tailwind, Nuxt UI, then the layer's theme (see the file).
  css: ['~/assets/css/main.css'],

  ui: {
    eslint: {
      // The base layer's component classes (its theme.css, `@layer components`). They are real,
      // but they are not utilities, so `no-unknown-classes` cannot find them in Tailwind's own list.
      ignore: ['^tui-(?:label|btn|btn-accent)$', '^num-display$', '^glow-dot$'],
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  // Server-only unless under `public`. Override with NUXT_* environment variables.
  runtimeConfig: {
    /** Sent to upstream APIs. NWS asks for an identifying value: set NUXT_UPSTREAM_USER_AGENT in production. */
    upstreamUserAgent: 'weather-app/1.0',
    /** Optional. Switches Open-Meteo calls to the commercial endpoints. */
    openMeteoApiKey: '',
    public: {
      siteUrl: ''
    }
  },

  // Kept equal to wrangler.jsonc compatibility_date.
  compatibilityDate: '2026-06-30',

  nitro: {
    // Upstream responses are cached in Workers KV (binding in wrangler.jsonc); see
    // server/utils/cache.ts. In development Nitro's default filesystem cache is used instead.
    storage: {
      cache: { driver: 'cloudflare-kv-binding', binding: 'CACHE' }
    }
  },

  // Only the chart types and parts the app uses, to keep the client bundle small.
  echarts: {
    renderer: 'svg',
    charts: ['LineChart', 'BarChart'],
    components: ['GridComponent', 'TooltipComponent', 'AxisPointerComponent']
  },

  // The layer bundles `lucide`; this app also draws its weather icons from `meteocons`, so the
  // server bundle is restated with both. The weather set's names are built at runtime, where the
  // scanner cannot see them, and are listed for the client bundle by hand. Nothing is ever
  // fetched from api.iconify.design (the layer's `fallbackToApi: false`).
  icon: {
    clientBundle: { icons: CONDITION_ICONS },
    serverBundle: { collections: ['lucide', 'meteocons'] }
  }
})
