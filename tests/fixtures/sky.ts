import type { OrbitalElements } from '../../server/providers/types'
import type { SwpcKpResponse } from '../../server/providers/swpc/normalize'

/**
 * Element set for the International Space Station as celestrak.org/NORAD/elements/gp.php returns
 * it with FORMAT=JSON (an array of one), captured on 2026-12-15.
 */
export const spaceStationResponse = [{
  OBJECT_NAME: 'ISS (ZARYA)',
  OBJECT_ID: '1998-067A',
  EPOCH: '2026-12-15T04:37:52.799808',
  MEAN_MOTION: 15.49880384,
  ECCENTRICITY: 0.00070765,
  INCLINATION: 51.6314,
  RA_OF_ASC_NODE: 124.251,
  ARG_OF_PERICENTER: 130.5829,
  MEAN_ANOMALY: 229.5777,
  EPHEMERIS_TYPE: 0,
  CLASSIFICATION_TYPE: 'U',
  NORAD_CAT_ID: 25544,
  ELEMENT_SET_NO: 999,
  REV_AT_EPOCH: 59981,
  BSTAR: 0.0001039736,
  MEAN_MOTION_DOT: 5.459e-5,
  MEAN_MOTION_DDOT: 0
}]

export const spaceStation: OrbitalElements = {
  name: 'ISS (ZARYA)',
  epoch: '2026-12-15T04:37:52.799Z',
  elements: spaceStationResponse[0]!
}

/**
 * Rows in the shape of services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json:
 * three-hour steps, UTC times with no zone marker, measured steps followed by predicted ones.
 */
export const kpForecastResponse: SwpcKpResponse = [
  { time_tag: '2026-12-15T18:00:00', kp: 2.33, observed: 'observed', noaa_scale: null },
  { time_tag: '2026-12-15T21:00:00', kp: 3, observed: 'estimated', noaa_scale: null },
  { time_tag: '2026-12-16T00:00:00', kp: 6.67, observed: 'predicted', noaa_scale: 'G2' },
  { time_tag: '2026-12-16T03:00:00', kp: 7, observed: 'predicted', noaa_scale: 'G3' },
  { time_tag: '2026-12-16T06:00:00', kp: 4, observed: 'predicted', noaa_scale: null },
  // Unusable rows.
  { time_tag: 'not a time', kp: 5, observed: 'predicted', noaa_scale: null },
  { time_tag: '2026-12-16T09:00:00', kp: null, observed: 'predicted', noaa_scale: null }
]
