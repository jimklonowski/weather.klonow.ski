import { describe, expect, it } from 'vitest'
import { basemapPaint, basemapTokens, themeBasemap } from '../app/utils/mapTheme'

// A stand-in preset: each token's "color" is its own name, so a test reads which token was used.
type Tokens = Parameters<typeof themeBasemap>[1]
const tokens = new Proxy({}, { get: (_, key) => `token:${String(key)}` }) as Tokens

// A cut of OpenFreeMap's positron style: real layer ids, literal colors as the style ships them.
const style = {
  version: 8,
  layers: [
    { id: 'background', type: 'background', paint: { 'background-color': 'rgb(242,243,240)' } },
    { id: 'park', type: 'fill', paint: { 'fill-color': 'rgb(230,233,229)' } },
    { id: 'water', type: 'fill', paint: { 'fill-color': 'rgb(194,200,202)', 'fill-antialias': true } },
    { id: 'building', type: 'fill', paint: { 'fill-color': 'rgb(234,234,229)', 'fill-outline-color': 'rgb(219,219,218)' } },
    { id: 'waterway', type: 'line', paint: { 'line-color': 'hsl(195,17%,78%)' } },
    { id: 'highway_motorway_casing', type: 'line', paint: { 'line-color': 'rgb(213,213,213)', 'line-width': 2 } },
    { id: 'highway_motorway_inner', type: 'line', paint: { 'line-color': '#fff' } },
    { id: 'highway_minor', type: 'line', paint: { 'line-color': '#fff' } },
    { id: 'boundary_state', type: 'line', paint: { 'line-color': 'rgb(230,204,207)' } },
    { id: 'highway-shield-us-interstate', type: 'symbol', layout: { 'icon-image': 'us-interstate_{ref_length}' }, paint: { 'text-color': '#000' } },
    { id: 'label_city', type: 'symbol', layout: { 'icon-image': 'circle-11', 'text-field': '{name}' }, paint: { 'text-color': '#000', 'text-halo-color': '#fff', 'text-halo-width': 1 } },
    { id: 'water_name', type: 'symbol', layout: { 'text-field': '{name}' }, paint: { 'text-color': 'rgb(157,169,177)' } },
    { id: 'something_new', type: 'symbol', paint: { 'text-color': '#123', 'icon-color': '#456' } },
    { id: 'hillshade', type: 'raster', paint: { 'raster-opacity': 0.4 } }
  ]
}

const COLOR = /^(?:#|rgb|hsl)/

describe('themeBasemap', () => {
  const themed = themeBasemap(style, tokens)
  const layer = (id: string) => themed.layers.find(l => l.id === id)!

  it('leaves no literal color in any layer', () => {
    for (const { id, paint } of themed.layers) {
      for (const [property, value] of Object.entries(paint)) {
        if (property.endsWith('-color')) expect(value, `${id} ${property}`).toMatch(/^token:/)
        else expect(String(value), `${id} ${property}`).not.toMatch(COLOR)
      }
    }
  })

  it('paints land, water and roads from the tokens meant for them', () => {
    expect(layer('background').paint['background-color']).toBe('token:raised')
    expect(layer('park').paint['fill-color']).toBe('token:inset')
    expect(layer('water').paint['fill-color']).toBe('token:accent-bg')
    expect(layer('waterway').paint['line-color']).toBe('token:accent-bg')
    expect(layer('building').paint).toMatchObject({ 'fill-color': 'token:inset', 'fill-outline-color': 'token:line' })
    expect(layer('highway_motorway_casing').paint['line-color']).toBe('token:line')
    expect(layer('highway_motorway_inner').paint['line-color']).toBe('token:line-field')
    expect(layer('highway_minor').paint['line-color']).toBe('token:line')
    expect(layer('boundary_state').paint['line-color']).toBe('token:ghost')
  })

  it('gives every label a halo in the land color, also where the style had none', () => {
    expect(layer('label_city').paint).toMatchObject({ 'text-color': 'token:dim', 'text-halo-color': 'token:raised' })
    expect(layer('water_name').paint).toMatchObject({ 'text-color': 'token:accent', 'text-halo-color': 'token:raised' })
  })

  it('keeps what is not a color', () => {
    expect(layer('water').paint['fill-antialias']).toBe(true)
    expect(layer('highway_motorway_casing').paint['line-width']).toBe(2)
    expect(layer('label_city').paint['text-halo-width']).toBe(1)
    expect(layer('label_city').layout['text-field']).toBe('{name}')
    expect(layer('hillshade').paint).toEqual({ 'raster-opacity': 0.4 })
  })

  it('drops the sprite images it cannot recolor', () => {
    expect(themed.layers.some(l => l.id.includes('shield'))).toBe(false)
    expect(layer('label_city').layout).not.toHaveProperty('icon-image')
  })

  it('gives a layer it has never heard of tokens too', () => {
    expect(layer('something_new').paint).toMatchObject({ 'text-color': 'token:muted', 'icon-color': 'token:line' })
  })

  it('does not change the style it was given', () => {
    expect(style.layers).toHaveLength(14)
    expect(style.layers[0]!.paint['background-color']).toBe('rgb(242,243,240)')
    expect(style.layers[10]!.layout).toHaveProperty('icon-image')
  })
})

describe('basemapPaint', () => {
  it('is the token map with the preset\'s values, which is what a mode change repaints', () => {
    const city = style.layers[10]!
    expect(basemapTokens(city)).toEqual({ 'text-color': 'dim', 'text-halo-color': 'raised' })
    expect(basemapPaint(city, tokens)).toEqual({ 'text-color': 'token:dim', 'text-halo-color': 'token:raised' })
  })
})
