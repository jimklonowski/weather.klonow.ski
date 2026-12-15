const DEFAULT_USER_AGENT = 'weather-app/1.0'

/**
 * Liveness check. `upstreamIdentified` says whether NUXT_UPSTREAM_USER_AGENT has been set, which
 * the National Weather Service asks of API clients; it never reveals the value.
 */
export default defineEventHandler(event => ({
  status: 'ok',
  time: new Date().toISOString(),
  upstreamIdentified: useRuntimeConfig(event).upstreamUserAgent !== DEFAULT_USER_AGENT
}))
