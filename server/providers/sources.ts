import type { DataSource } from '../../shared/types/weather'

/** Attribution records for every upstream. Rendered next to the data and in the footer. */
export const SOURCES = {
  openMeteo: {
    id: 'open-meteo',
    name: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    license: 'CC BY 4.0'
  },
  openMeteoAirQuality: {
    id: 'open-meteo-air-quality',
    name: 'Open-Meteo (CAMS)',
    url: 'https://open-meteo.com/en/docs/air-quality-api',
    license: 'CC BY 4.0'
  },
  nws: {
    id: 'nws',
    name: 'NOAA National Weather Service',
    url: 'https://www.weather.gov/',
    license: 'Public domain'
  },
  iemNexrad: {
    id: 'iem-nexrad',
    name: 'Iowa Environmental Mesonet (NEXRAD)',
    url: 'https://mesonet.agron.iastate.edu/'
  },
  iemHrrr: {
    id: 'iem-hrrr',
    name: 'Iowa Environmental Mesonet (NOAA HRRR)',
    url: 'https://mesonet.agron.iastate.edu/'
  },
  astronomy: {
    id: 'astronomy-engine',
    name: 'Astronomy Engine',
    url: 'https://github.com/cosinekitty/astronomy',
    license: 'MIT'
  },
  swpc: {
    id: 'noaa-swpc',
    name: 'NOAA Space Weather Prediction Center',
    url: 'https://www.swpc.noaa.gov/',
    license: 'Public domain'
  },
  celestrak: {
    id: 'celestrak',
    name: 'CelesTrak',
    url: 'https://celestrak.org/'
  },
  wpc: {
    id: 'noaa-wpc',
    name: 'NOAA Weather Prediction Center',
    url: 'https://www.wpc.ncep.noaa.gov/',
    license: 'Public domain'
  },
  spc: {
    id: 'noaa-spc',
    name: 'NOAA Storm Prediction Center',
    url: 'https://www.spc.noaa.gov/',
    license: 'Public domain'
  },
  cpc: {
    id: 'noaa-cpc',
    name: 'NOAA Climate Prediction Center',
    url: 'https://www.cpc.ncep.noaa.gov/',
    license: 'Public domain'
  },
  nhc: {
    id: 'noaa-nhc',
    name: 'NOAA National Hurricane Center',
    url: 'https://www.nhc.noaa.gov/',
    license: 'Public domain'
  }
} as const satisfies Record<string, DataSource>
