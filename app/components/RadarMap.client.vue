<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import type { ExpressionSpecification, GeoJSONSource, MapLayerMouseEvent, StyleSpecification } from 'maplibre-gl'
// MapLibre looks for its worker next to its own module, which does not survive bundling: hand it
// the URL of the emitted file instead.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Coordinates, RadarFrame, RadarWarning, WarningKind } from '#shared/types/weather'
import { CONUS_RADAR_BOUNDS, isWithinBounds } from '#shared/utils/location'
import { radarFrameKey } from '#shared/utils/radar'

/**
 * A MapLibre map with one raster layer per radar frame, and the outlines of active warnings over
 * them. Only the frame being shown is loaded until `preload` is set (the visitor pressed play or
 * scrubbed), so an idle page asks the radar provider for a single set of tiles rather than a
 * whole loop. Which frames have finished loading is reported through `loaded`, so playback can
 * wait for a frame instead of flashing an empty map.
 */
const props = defineProps<{
  frames: RadarFrame[]
  index: number
  preload: boolean
  center: Coordinates | null
  /** Credit for the radar imagery, shown in the map's attribution control. */
  attribution: string
  warnings: RadarWarning[]
  showWarnings: boolean
}>()

const emit = defineEmits<{
  /** Keys (`radarFrameKey`) of the frames whose tiles for the current view have loaded. */
  loaded: [keys: string[]]
  /** Ids of the warnings under a click, most severe first; empty for a click elsewhere. */
  select: [ids: string[]]
}>()

const RADAR_OPACITY = 0.75
/** One basemap for both modes: its colors are replaced with the theme's tokens (utils/mapTheme.ts). */
const BASEMAP = 'https://tiles.openfreemap.org/styles/positron'
const WARNINGS = 'warnings'
const WARNINGS_FILL = 'warnings-fill'
const WARNINGS_LINE = 'warnings-line'

/** The theme token each kind of warning is drawn in: the status colors, most urgent first. */
const WARNING_TOKENS: Record<WarningKind, TokenKey> = {
  'tornado': 'danger',
  'severe-thunderstorm': 'ember',
  'flood': 'accent',
  'winter': 'warn',
  'other': 'dim'
}

// The preset the reader is on (base layer). The map is painted from its tokens and repainted when
// the mode changes; the controls and the marker are CSS, which follows by itself.
const { preset } = useSuiteTheme()
const container = useTemplateRef<HTMLDivElement>('container')
const failed = ref<'webgl' | 'basemap' | null>(null)

let map: MapLibreMap | null = null
let marker: Marker | null = null
let styleReady = false
let unmounted = false
/** Radar layer ids currently on the map. */
let added = new Set<string>()
let reportQueued = false

/** Brings the map's radar layers in line with the props. */
function sync() {
  if (!map || !styleReady) return
  const current = props.frames[props.index]
  const wanted = props.preload ? props.frames : (current ? [current] : [])
  const known = new Set(props.frames.map(radarFrameKey))

  for (const id of added) {
    if (known.has(id)) continue
    if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(id)) map.removeSource(id)
    added.delete(id)
  }

  // Radar goes under the warning outlines, and both under the basemap's labels, so place names
  // stay readable.
  const below = map.getLayer(WARNINGS_FILL) ? WARNINGS_FILL : firstLabel()

  for (const frame of wanted) {
    const id = radarFrameKey(frame)
    if (added.has(id)) continue
    map.addSource(id, {
      type: 'raster',
      tiles: [filteredTileUrl(frame.tileUrl)],
      tileSize: 256,
      maxzoom: 10,
      bounds: [...CONUS_RADAR_BOUNDS],
      attribution: props.attribution
    })
    map.addLayer({
      id,
      type: 'raster',
      source: id,
      paint: { 'raster-opacity': 0, 'raster-fade-duration': 0 }
    }, below)
    added.add(id)
  }

  const currentId = current ? radarFrameKey(current) : null
  for (const id of added) {
    map.setPaintProperty(id, 'raster-opacity', id === currentId ? RADAR_OPACITY : 0)
  }
  queueReport()
}

function firstLabel(): string | undefined {
  return map?.getStyle().layers.find(layer => layer.type === 'symbol')?.id
}

/** Tells the page which frames are ready, at most once per animation frame. */
function queueReport() {
  if (reportQueued) return
  reportQueued = true
  requestAnimationFrame(() => {
    reportQueued = false
    if (!map) return
    emit('loaded', [...added].filter(id => map!.getSource(id) && map!.isSourceLoaded(id)))
  })
}

function warningsData() {
  return {
    type: 'FeatureCollection' as const,
    features: props.warnings.map(warning => ({
      type: 'Feature' as const,
      properties: { id: warning.id, kind: warning.kind },
      geometry: warning.geometry
    }))
  }
}

/** `kind` → color, from the current preset. */
function warningColor(): ExpressionSpecification {
  const tokens = preset.value.tokens
  const pairs = Object.entries(WARNING_TOKENS).flatMap(([kind, token]) => [kind, tokens[token]])
  // A `match` with its pairs spread in: MapLibre's tuple type cannot follow a spread.
  return ['match', ['get', 'kind'], ...pairs, tokens.dim] as unknown as ExpressionSpecification
}

/** Adds the warning outlines, or brings them up to date with the props. */
function syncWarnings() {
  if (!map || !styleReady) return
  const source = map.getSource<GeoJSONSource>(WARNINGS)
  if (source) {
    source.setData(warningsData())
  }
  else {
    map.addSource(WARNINGS, { type: 'geojson', data: warningsData() })
    const label = firstLabel()
    map.addLayer({
      id: WARNINGS_FILL,
      type: 'fill',
      source: WARNINGS,
      paint: { 'fill-color': warningColor(), 'fill-opacity': 0.14 }
    }, label)
    map.addLayer({
      id: WARNINGS_LINE,
      type: 'line',
      source: WARNINGS,
      paint: { 'line-color': warningColor(), 'line-width': 2 }
    }, label)
  }
  const visibility = props.showWarnings ? 'visible' : 'none'
  map.setLayoutProperty(WARNINGS_FILL, 'visibility', visibility)
  map.setLayoutProperty(WARNINGS_LINE, 'visibility', visibility)
}

/** Repaints the basemap and the warnings in the current preset: the radar layers stay as they are. */
function repaint() {
  if (!map || !styleReady) return
  // MapLibre types each paint property by name; these names come from the layers themselves
  // (utils/mapTheme.ts) as plain strings.
  const paint = map.setPaintProperty.bind(map) as (layer: string, property: string, value: unknown) => unknown
  for (const layer of map.getStyle().layers) {
    if (layer.id === WARNINGS_FILL || layer.id === WARNINGS_LINE || added.has(layer.id)) continue
    for (const [property, color] of Object.entries(basemapPaint(layer, preset.value.tokens))) {
      paint(layer.id, property, color)
    }
  }
  if (map.getLayer(WARNINGS_FILL)) {
    paint(WARNINGS_FILL, 'fill-color', warningColor())
    paint(WARNINGS_LINE, 'line-color', warningColor())
  }
}

function placeMarker() {
  if (!map) return
  marker?.remove()
  marker = null
  if (!props.center) return
  // A square in the accent, drawn by the page's own classes so it follows the mode.
  const element = document.createElement('div')
  element.className = 'size-3.5 border-2 border-accent bg-bg shadow-(--panel-shadow)'
  marker = new Marker({ element })
    .setLngLat([props.center.longitude, props.center.latitude])
    .addTo(map)
}

function initialView(): { center: [number, number], zoom: number } {
  if (props.center && isWithinBounds(props.center, CONUS_RADAR_BOUNDS)) {
    return { center: [props.center.longitude, props.center.latitude], zoom: 6.5 }
  }
  return { center: [-96, 38.5], zoom: 3.3 }
}

/** The warnings under a click, in the order the page lists them (most severe first). */
function onClick(event: MapLayerMouseEvent) {
  if (!map?.getLayer(WARNINGS_FILL) || !props.showWarnings) return
  const hits = map.queryRenderedFeatures(event.point, { layers: [WARNINGS_FILL] })
  const ids = new Set(hits.map(feature => String(feature.properties?.id)))
  emit('select', props.warnings.filter(warning => ids.has(warning.id)).map(warning => warning.id).reverse())
}

onMounted(async () => {
  let basemap: StyleSpecification
  try {
    basemap = await $fetch<StyleSpecification>(BASEMAP)
  }
  catch (error) {
    console.warn('[radar] basemap style could not be loaded:', error)
    failed.value = 'basemap'
    return
  }
  if (unmounted || !container.value) return

  try {
    setWorkerUrl(workerUrl)
    registerRadarProtocol()
    map = new MapLibreMap({
      container: container.value,
      style: themeBasemap(basemap, preset.value.tokens),
      ...initialView(),
      minZoom: 2.5,
      maxZoom: 11,
      attributionControl: false,
      // On touch screens one finger scrolls the page and two move the map.
      cooperativeGestures: true
    })
  }
  catch (error) {
    // No WebGL, most often.
    console.warn('[radar] map could not start:', error)
    failed.value = 'webgl'
    return
  }

  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right')

  map.on('style.load', () => {
    styleReady = true
    added = new Set()
    // The mode may have changed while the style was on its way.
    repaint()
    syncWarnings()
    sync()
  })
  map.on('sourcedata', (event) => {
    if (event.sourceId && added.has(event.sourceId)) queueReport()
  })
  map.on('idle', queueReport)
  map.on('click', onClick)
  map.on('mouseenter', WARNINGS_FILL, () => {
    if (map) map.getCanvas().style.cursor = 'pointer'
  })
  map.on('mouseleave', WARNINGS_FILL, () => {
    if (map) map.getCanvas().style.cursor = ''
  })
  placeMarker()
})

watch(() => [props.frames, props.index, props.preload], sync)

watch(() => [props.warnings, props.showWarnings], syncWarnings)

watch(preset, repaint)

watch(() => props.center, () => {
  if (!map) return
  placeMarker()
  map.flyTo({ ...initialView(), essential: false })
})

onBeforeUnmount(() => {
  unmounted = true
  marker?.remove()
  map?.remove()
  map = null
})
</script>

<template>
  <div class="relative size-full">
    <!-- data-radar-map: the hook for the MapLibre control styles in assets/css/main.css. -->
    <div
      ref="container"
      data-radar-map
      class="size-full"
    />
    <div
      v-if="failed"
      class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-raised p-6 text-center"
    >
      <UIcon
        name="i-lucide-map-pin-off"
        class="size-6 text-muted"
      />
      <p class="font-medium tracking-[0.12em] text-warn uppercase">
        {{ failed === 'webgl' ? 'The map could not start' : 'The map could not be loaded' }}
      </p>
      <p class="max-w-sm text-small text-muted">
        {{ failed === 'webgl'
          ? 'This browser or device does not have WebGL available, which the radar map needs.'
          : 'The map provider is not responding right now. This is usually brief.' }}
      </p>
    </div>
  </div>
</template>
