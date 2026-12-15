/**
 * One clock for the whole page. The server stamps it at request time and the client keeps that
 * value through hydration (so "9 min ago" matches), then ticks every 30 seconds.
 */
export function useNow() {
  const now = useState('wx-now', () => Date.now())

  if (import.meta.client) {
    const started = useState('wx-now-ticking', () => false)
    if (!started.value) {
      started.value = true
      onNuxtReady(() => {
        now.value = Date.now()
        setInterval(() => {
          now.value = Date.now()
        }, 30_000)
      })
    }
  }

  return now
}
