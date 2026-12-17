import type {
  NwsAlertsResponse,
  NwsObservationResponse,
  NwsPointResponse,
  NwsStationsResponse
} from '../../server/providers/nws/normalize'

/** Trimmed responses in the shapes api.weather.gov returns. */

export const pointResponse: NwsPointResponse = {
  properties: {
    cwa: 'LOT',
    observationStations: 'https://api.weather.gov/gridpoints/LOT/75,72/stations',
    timeZone: 'America/Chicago',
    relativeLocation: { properties: { city: 'Chicago', state: 'IL' } }
  }
}

export const stationsResponse: NwsStationsResponse = {
  features: [
    {
      // GeoJSON order: longitude, latitude.
      geometry: { coordinates: [-87.75222, 41.78611] },
      properties: { stationIdentifier: 'KMDW', name: 'Chicago, Chicago Midway Airport' }
    },
    {
      // No position: cannot be used.
      properties: { stationIdentifier: 'KXXX', name: 'Broken' }
    },
    {
      geometry: { coordinates: [-87.93194, 41.96028] },
      properties: { stationIdentifier: 'KORD', name: 'Chicago, Chicago-O\'Hare International Airport' }
    },
    {
      geometry: { coordinates: [-87.60833, 41.86667] },
      properties: { stationIdentifier: 'KCGX', name: 'Northerly Island' }
    }
  ]
}

export const observationResponse: NwsObservationResponse = {
  properties: {
    timestamp: '2026-12-14T19:53:00+00:00',
    textDescription: 'Light Snow',
    icon: 'https://api.weather.gov/icons/land/day/snow?size=medium',
    temperature: { unitCode: 'wmoUnit:degC', value: 1.1 },
    dewpoint: { unitCode: 'wmoUnit:degC', value: -1.1 },
    windDirection: { unitCode: 'wmoUnit:degree_(angle)', value: 290 },
    windSpeed: { unitCode: 'wmoUnit:km_h-1', value: 22.32 },
    windGust: { unitCode: 'wmoUnit:km_h-1', value: null },
    barometricPressure: { unitCode: 'wmoUnit:Pa', value: 101420 },
    seaLevelPressure: { unitCode: 'wmoUnit:Pa', value: 101480 },
    visibility: { unitCode: 'wmoUnit:m', value: 4828 },
    relativeHumidity: { unitCode: 'wmoUnit:percent', value: 85.2 },
    windChill: { unitCode: 'wmoUnit:degC', value: -3.9 },
    heatIndex: { unitCode: 'wmoUnit:degC', value: null },
    precipitationLastHour: { unitCode: 'wmoUnit:mm', value: null }
  }
}

/** Alerts as of 2026-12-14T20:00Z, in no particular order. */
export const alertsResponse: NwsAlertsResponse = {
  features: [
    {
      id: 'https://api.weather.gov/alerts/urn:oid:wind',
      properties: {
        id: 'urn:oid:wind',
        event: 'Wind Advisory',
        headline: 'Wind Advisory issued December 14 at 9:12AM CST',
        description: 'West winds 20 to 30 mph with gusts up to 50 mph.',
        instruction: null,
        severity: 'Moderate',
        urgency: 'Expected',
        certainty: 'Likely',
        status: 'Actual',
        messageType: 'Alert',
        effective: '2026-12-14T09:12:00-06:00',
        onset: '2026-12-14T12:00:00-06:00',
        // The message expires before the event ends: still active.
        expires: '2026-12-14T13:00:00-06:00',
        ends: '2026-12-15T00:00:00-06:00',
        senderName: 'NWS Chicago IL',
        areaDesc: 'Cook; DuPage'
      }
    },
    {
      properties: {
        id: 'urn:oid:winter-storm',
        event: 'Winter Storm Warning',
        headline: 'Winter Storm Warning issued December 14 at 10:30AM CST',
        description: '  Heavy snow expected. Total accumulations of 6 to 9 inches.\n',
        instruction: '  Travel only in an emergency.  ',
        severity: 'Severe',
        urgency: 'Expected',
        certainty: 'Likely',
        status: 'Actual',
        messageType: 'Update',
        effective: '2026-12-14T10:30:00-06:00',
        onset: '2026-12-14T18:00:00-06:00',
        expires: '2026-12-15T06:00:00-06:00',
        ends: '2026-12-15T12:00:00-06:00',
        senderName: 'NWS Chicago IL',
        areaDesc: 'Cook'
      }
    },
    {
      properties: {
        id: 'urn:oid:tornado',
        event: 'Tornado Warning',
        severity: 'Extreme',
        status: 'Actual',
        messageType: 'Alert',
        effective: '2026-12-14T13:55:00-06:00',
        onset: '2026-12-14T13:55:00-06:00',
        expires: '2026-12-14T14:30:00-06:00',
        ends: null
      }
    },
    {
      properties: {
        id: 'urn:oid:lakeshore',
        event: 'Lakeshore Flood Warning',
        severity: 'Severe',
        status: 'Actual',
        messageType: 'Alert',
        effective: '2026-12-14T08:00:00-06:00',
        onset: '2026-12-14T15:00:00-06:00',
        expires: '2026-12-15T03:00:00-06:00'
      }
    },
    {
      properties: {
        id: 'urn:oid:test',
        event: 'Test Message',
        severity: 'Minor',
        status: 'Test',
        messageType: 'Alert',
        expires: '2026-12-15T00:00:00-06:00'
      }
    },
    {
      properties: {
        id: 'urn:oid:cancelled',
        event: 'Dense Fog Advisory',
        severity: 'Minor',
        status: 'Actual',
        messageType: 'Cancel',
        expires: '2026-12-15T00:00:00-06:00'
      }
    },
    {
      properties: {
        id: 'urn:oid:over',
        event: 'Freeze Warning',
        severity: 'Moderate',
        status: 'Actual',
        messageType: 'Alert',
        expires: '2026-12-14T08:00:00-06:00',
        ends: '2026-12-14T09:00:00-06:00'
      }
    },
    {
      id: 'https://api.weather.gov/alerts/urn:oid:statement',
      properties: {
        event: 'Special Weather Statement',
        severity: 'Unknown',
        status: 'Actual',
        messageType: 'Alert',
        effective: '2026-12-14T11:00:00-06:00'
      }
    },
    // Malformed: nothing to show.
    { properties: { severity: 'Severe', status: 'Actual' } }
  ]
}
