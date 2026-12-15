// The radar page's basemap, painted from the suite's color tokens.
//
// The map is OpenFreeMap's "positron" style: vector tiles, with every color written into the style
// as a literal. Those literals are replaced here, layer by layer, with the tokens of the preset the
// reader is on (useSuiteTheme, base layer), so the map is the page's own surface in dark and in
// paper rather than a second palette beside it. The layer ids are OpenFreeMap's; a layer this file
// has never heard of still gets a token (the fallback at the end of each branch), never its literal.
//
// No imports: TokenKey and Tokens are auto-imported types from the base layer, and the style is
// typed structurally so a test can run this in plain node.

interface BasemapLayer {
  id: string
  type: string
  layout?: Record<string, unknown>
  paint?: Record<string, unknown>
}

interface BasemapStyle {
  layers: BasemapLayer[]
}

const has = (id: string, ...words: string[]) => words.some(word => id.includes(word))

/** Which token paints each color property of a layer. */
export function basemapTokens(layer: BasemapLayer): Record<string, TokenKey> {
  const { id, type } = layer
  const named = ((): Record<string, TokenKey> => {
    switch (type) {
      case 'background':
        // Land is the panel surface the map sits in.
        return { 'background-color': 'raised' }
      case 'fill':
        if (has(id, 'water')) return { 'fill-color': 'accent-bg' }
        if (has(id, 'building')) return { 'fill-color': 'inset', 'fill-outline-color': 'line' }
        if (has(id, 'pier')) return { 'fill-color': 'raised' }
        // Parks, woods, ice, built-up areas, airfields: one quiet step off the land.
        return { 'fill-color': 'inset' }
      case 'line':
        if (has(id, 'waterway')) return { 'line-color': 'accent-bg' }
        if (has(id, 'boundary')) return { 'line-color': 'ghost' }
        // The gaps in a dashed railway, and piers, are land showing through.
        if (has(id, 'dashline', 'pier')) return { 'line-color': 'raised' }
        if (has(id, 'motorway')) return { 'line-color': has(id, 'casing') ? 'line' : 'line-field' }
        if (has(id, 'major')) return { 'line-color': has(id, 'casing') ? 'line' : 'line-accent' }
        return { 'line-color': 'line' }
      case 'symbol': {
        // Labels sit over the radar: the halo is the land color, so a name keeps a readable edge
        // on any echo.
        const halo: TokenKey = 'raised'
        if (has(id, 'water')) return { 'text-color': 'accent', 'text-halo-color': halo }
        if (has(id, 'country', 'state', 'city')) return { 'text-color': 'dim', 'text-halo-color': halo }
        if (has(id, 'highway', 'road', 'airport')) return { 'text-color': 'faint', 'text-halo-color': halo }
        return { 'text-color': 'muted', 'text-halo-color': halo }
      }
      default:
        return {}
    }
  })()

  // Any other color the layer declares (an icon tint, a newer property) is a line color at most.
  for (const property of Object.keys(layer.paint ?? {})) {
    if (property.endsWith('-color') && !(property in named)) named[property] = 'line'
  }
  return named
}

/** The color properties of a layer, as values of the given preset. */
export function basemapPaint(layer: BasemapLayer, tokens: Tokens): Record<string, string> {
  return Object.fromEntries(Object.entries(basemapTokens(layer)).map(([property, token]) => [property, tokens[token]]))
}

/**
 * The style with every color taken from the tokens. Sprite images cannot be recolored, so they go:
 * the highway shields (a number with no shield is noise) and the dots beside place names.
 */
export function themeBasemap<S extends BasemapStyle>(style: S, tokens: Tokens): S {
  const layers = style.layers
    .filter(layer => !has(layer.id, 'shield'))
    .map((layer) => {
      const layout = { ...layer.layout }
      delete layout['icon-image']
      return { ...layer, layout, paint: { ...layer.paint, ...basemapPaint(layer, tokens) } }
    })
  return { ...style, layers }
}
