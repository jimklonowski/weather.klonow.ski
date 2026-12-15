// https://nuxt.com/docs/api/configuration/nuxt-config
import { CONDITION_ICONS } from './shared/utils/conditions'

export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    '@pinia/nuxt',
    '@vueuse/nuxt',
    'nitro-cloudflare-dev',
    'nuxt-echarts'
  ],

  devtools: {
    enabled: true
  },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      link: [
        { rel: 'icon', href: '/favicon.ico', sizes: '32x32' },
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ]
    }
  },

  css: ['~/assets/css/main.css'],

  ui: {
    eslint: {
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

  // The dev server's hostname and TLS files come from the environment (.env, see .env.example):
  // which machine this runs on, and under what name, is not this public file's to say. With none
  // set, `pnpm dev` is plain http on localhost.
  devServer: {
    ...(process.env.DEV_HOST ? { host: process.env.DEV_HOST } : {}),
    port: 3000,
    ...(process.env.DEV_TLS_CERT && process.env.DEV_TLS_KEY
      ? { https: { cert: process.env.DEV_TLS_CERT, key: process.env.DEV_TLS_KEY } }
      : {})
  },

  compatibilityDate: '2026-06-30',

  nitro: {
    preset: 'cloudflare_module',
    cloudflare: {
      deployConfig: true,
      nodeCompat: true
    },
    // Upstream responses are cached in Workers KV (binding in wrangler.jsonc); see
    // server/utils/cache.ts. In development Nitro's default filesystem cache is used instead.
    storage: {
      cache: { driver: 'cloudflare-kv-binding', binding: 'CACHE' }
    }
  },

  vite: {
    server: {
      // Vite rejects requests for hostnames it does not know; let the custom dev host through.
      allowedHosts: process.env.DEV_HOST ? [process.env.DEV_HOST] : []
    }
  },

  // Only the chart types and parts the app uses, to keep the client bundle small.
  echarts: {
    renderer: 'svg',
    charts: ['LineChart', 'BarChart'],
    components: ['GridComponent', 'TooltipComponent', 'AxisPointerComponent', 'TitleComponent']
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  // Icons are served by this site only: the ones the scanner finds (plus the weather set, whose
  // names are built at runtime) are compiled into the client bundle, the collections are bundled
  // for server rendering, and nothing is ever fetched from api.iconify.design.
  icon: {
    clientBundle: { scan: true, icons: CONDITION_ICONS },
    serverBundle: { collections: ['lucide', 'meteocons'] },
    fallbackToApi: false
  }
})
