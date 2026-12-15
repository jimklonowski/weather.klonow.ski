import type { RadarFrameSet } from '#shared/types/weather'

/** Radar tile layers: observed frames and, separately, simulated forecast frames. */
export default defineEventHandler(async (event): Promise<RadarFrameSet> => {
  try {
    const frames = await getRadarFrames(event)
    setCacheHeaders(event, 30, CACHE_TTL.radar.maxAge)
    return frames
  }
  catch (error) {
    throw toApiError(error)
  }
})
