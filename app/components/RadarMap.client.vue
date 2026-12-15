<script setup lang="ts">
import 'maplibre-gl/dist/maplibre-gl.css'
import { AttributionControl, Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl'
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
const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark'
}

const colorMode = useColorMode()
const container = useTemplateRef<HTMLDivElement>('container')
const failed = ref(false)

let map: MapLibreMap | null = null
let marker: Marker | null = null
let styleReady = false
/** Layer ids currently on the map. */
let added = new Set<string>()

const styleUrl = computed(() => colorMode.value === 'dark' ? STYLES.dark : STYLES.light)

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

function placeMarker() {
  if (!map) return
  marker?.remove()
  marker = null
  if (!props.center) return
  marker = new Marker({ color: '#2563eb' })
    .setLngLat([props.center.longitude, props.center.latitude])
    .addTo(map)
}

function initialView(): { center: [number, number], zoom: number } {
  if (props.center && isWithinBounds(props.center, CONUS_RADAR_BOUNDS)) {
    return { center: [props.center.longitude, props.center.latitude], zoom: 6.5 }
  }
  return { center: [-96, 38.5], zoom: 3.3 }
}

onMounted(() => {
  if (!container.value) return
  try {
    setWorkerUrl(workerUrl)
    map = new MapLibreMap({
      container: container.value,
      style: styleUrl.value,
      ...initialView(),
      minZoom: 2.5,
      maxZoom: 11,
      attributionControl: false,
      // On touch screens one finger scrolls the page and two move the map.
      cooperativeGestures: true
    })
  } catch (error) {
    // No WebGL, most often.
    console.warn('[radar] map could not start:', error)
    failed.value = true
    return
  }

  map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
  map.addControl(new AttributionControl({ compact: true }), 'bottom-right')

  // Fires for the first style and again after every setStyle, which drops all added layers.
  map.on('style.load', () => {
    styleReady = true
    added = new Set()
    sync()
  })
  placeMarker()
})

watch(() => [props.frames, props.index, props.preload], sync)

watch(styleUrl, (url) => {
  if (!map) return
  styleReady = false
  map.setStyle(url)
})

watch(() => props.center, () => {
  if (!map) return
  placeMarker()
  map.flyTo({ ...initialView(), essential: false })
})

onBeforeUnmount(() => {
  marker?.remove()
  map?.remove()
  map = null
})
</script>

<template>
  <div class="relative size-full">
    <div
      ref="container"
      class="size-full"
    />
    <div
      v-if="failed"
      class="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-elevated p-6 text-center"
    >
      <UIcon
        name="i-lucide-map-pin-off"
        class="size-8 text-muted"
      />
      <p class="font-medium text-highlighted">
        The map could not start
      </p>
      <p class="max-w-sm text-sm text-muted">
        This browser or device does not have WebGL available, which the radar map needs.
      </p>
    </div>
  </div>
</template>
