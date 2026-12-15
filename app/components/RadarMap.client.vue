<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'
// MapLibre looks for its worker next to its own module, which does not survive bundling: hand it
// the URL of the emitted file instead.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { Coordinates, RadarFrame } from '#shared/types/weather'
import { CONUS_RADAR_BOUNDS, isWithinBounds } from '#shared/utils/location'

/**
 * A MapLibre map with one raster layer per radar frame. Only the frame being shown is loaded
 * until `preload` is set (the visitor pressed play or scrubbed), so an idle page asks the radar
 * provider for a single set of tiles rather than a whole loop.
 */
const props = defineProps<{
  frames: RadarFrame[]
  index: number
  preload: boolean
  center: Coordinates | null
  /** Credit for the radar imagery, shown in the map's attribution control. */
  attribution: string
}>()

const RADAR_OPACITY = 0.75
/** One basemap for both modes: its colors are replaced with the theme's tokens (utils/mapTheme.ts). */
const BASEMAP = 'https://tiles.openfreemap.org/styles/positron'

// The preset the reader is on (base layer). The map is painted from its tokens and repainted when
// the mode changes; the controls and the marker are CSS, which follows by itself.
const { preset } = useSuiteTheme()
const container = useTemplateRef<HTMLDivElement>('container')
const failed = ref<'webgl' | 'basemap' | null>(null)

let map: MapLibreMap | null = null
let marker: Marker | null = null
let styleReady = false
let unmounted = false
/** Layer ids currently on the map. */
let added = new Set<string>()

function layerId(frame: RadarFrame): string {
  return `radar-${frame.kind}-${frame.time ?? frame.leadMinutes}`
}

/** Brings the map's radar layers in line with the props. */
function sync() {
  if (!map || !styleReady) return
  const current = props.frames[props.index]
  const wanted = props.preload ? props.frames : (current ? [current] : [])
  const known = new Set(props.frames.map(layerId))

  for (const id of added) {
    if (known.has(id)) continue
    if (map.getLayer(id)) map.removeLayer(id)
    if (map.getSource(id)) map.removeSource(id)
    added.delete(id)
  }

  // Radar goes under the basemap's labels so place names stay readable.
  const firstLabel = map.getStyle().layers.find(layer => layer.type === 'symbol')?.id

  for (const frame of wanted) {
    const id = layerId(frame)
    if (added.has(id)) continue
    map.addSource(id, {
      type: 'raster',
      tiles: [frame.tileUrl],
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
    }, firstLabel)
    added.add(id)
  }

  const currentId = current ? layerId(current) : null
  for (const id of added) {
    map.setPaintProperty(id, 'raster-opacity', id === currentId ? RADAR_OPACITY : 0)
  }
}

/** Repaints the basemap in the current preset, layer by layer: the radar layers stay as they are. */
function repaint() {
  if (!map || !styleReady) return
  // MapLibre types each paint property by name; these names come from the layers themselves
  // (utils/mapTheme.ts) as plain strings.
  const paint = map.setPaintProperty.bind(map) as (layer: string, property: string, value: string) => unknown
  for (const layer of map.getStyle().layers) {
    for (const [property, color] of Object.entries(basemapPaint(layer, preset.value.tokens))) {
      paint(layer.id, property, color)
    }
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
    sync()
  })
  placeMarker()
})

watch(() => [props.frames, props.index, props.preload], sync)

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
