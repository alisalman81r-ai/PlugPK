// src/components/map/map-style.ts
//
// The look of the website's map (the landing-v2 daylight palette):
// OpenFreeMap's detailed `liberty` basemap — road names,
// shops, banks, mosques, transit, house numbers — recoloured in the brand's
// palette, with crisp labels and
// buildings that rise in 3D at street level.

import * as React from 'react'
import type { ExpressionSpecification, Map as MaplibreMap, StyleSpecification } from 'maplibre-gl'

/**
 * OpenFreeMap serves OpenStreetMap vector tiles with no key and no account.
 * Liberty is its most detailed style (~111 layers, points of interest at
 * street level); positron, the quiet one, has no POIs at all.
 */
export const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty'

/* ── Loading the style fast ───────────────────────────────────────────
 *
 * Measured on /map, the map took about 45 seconds to finish loading, and most
 * of that was not the map anyone sees:
 *
 *   Liberty draws a Natural Earth shaded-relief raster (`ne2_shaded`) under
 *   the country view. Each of its PNG tiles is 130–420 KB, and the country
 *   view needs a dozen of them, more than the vector tiles that carry the
 *   roads and names. brandMap() then turned that layer down to 18% opacity,
 *   a hint nobody could make out. Turning a layer down does not stop its
 *   tiles downloading, and MapLibre's `load` waits for every tile in the first
 *   view, so the loading mark stayed up until the relief arrived.
 *
 *   Its labels read "latin name / local-script name", so the first frame
 *   asked for Arabic-script and Devanagari glyph ranges as well as Latin —
 *   about 1.8 MB of font files — before brandMap() switched every label to
 *   English and those glyphs were never drawn.
 *
 *   The style JSON was only asked for once MapLibre's own JavaScript chunk had
 *   arrived, so nothing from the tile server started until then.
 *
 * So the style is fetched here, once per visit, and as soon as a page with a
 * map is opened (preloadMapStyle), in parallel with the map's JavaScript. The
 * raster source and its layers are taken out, and the labels set to English,
 * before MapLibre ever sees the style, so none of those tiles or glyphs is
 * requested. /map and /routes share the one
 * copy. If the fetch fails, the map falls back to the style URL, exactly as it
 * loaded before, so this can make the map faster but never break it.
 */

type LoadedStyle = StyleSpecification | string

let stylePromise: Promise<LoadedStyle> | null = null
let styleResult: LoadedStyle | null = null

/**
 * The style as the site draws it, before MapLibre loads it: no raster sources
 * or the layers that draw them, and every name label in English (the same
 * rewrite brandMap() makes, see ENGLISH_NAME), so no glyph is fetched for a
 * script the map will not show.
 */
function prepareStyle(style: StyleSpecification): StyleSpecification {
  const raster = new Set(
    Object.entries(style.sources)
      .filter(([, source]) => source.type === 'raster' || source.type === 'raster-dem')
      .map(([id]) => id),
  )
  return {
    ...style,
    sources: Object.fromEntries(Object.entries(style.sources).filter(([id]) => !raster.has(id))),
    layers: style.layers
      .filter((layer) => !('source' in layer) || !raster.has(String(layer.source)))
      .map((layer) => {
        if (layer.type !== 'symbol') return layer
        const field = layer.layout?.['text-field']
        if (field === undefined || field === null || !/"name|{name/.test(JSON.stringify(field))) return layer
        return { ...layer, layout: { ...layer.layout, 'text-field': ENGLISH_NAME } }
      }),
  }
}

/**
 * Starts fetching the map style, once. Safe to call from module scope: it does
 * nothing on the server. A failed fetch resolves to the style URL and is
 * retried on the next call.
 */
export function preloadMapStyle(): Promise<LoadedStyle> {
  if (typeof window === 'undefined') return Promise.resolve(MAP_STYLE)
  if (!stylePromise) {
    stylePromise = fetch(MAP_STYLE)
      .then((res) => (res.ok ? (res.json() as Promise<StyleSpecification>) : Promise.reject(new Error(`style ${res.status}`))))
      .then((style) => {
        styleResult = prepareStyle(style)
        return styleResult
      })
      .catch(() => {
        stylePromise = null
        return MAP_STYLE
      })
  }
  return stylePromise
}

/**
 * The style to hand to <Map mapStyle>, or null while it is still loading.
 * The object keeps its identity for the whole visit, so the map never sees a
 * "new" style and never reloads one.
 */
export function useMapStyle(): LoadedStyle | null {
  const [style, setStyle] = React.useState<LoadedStyle | null>(styleResult)
  React.useEffect(() => {
    if (style) return
    let live = true
    preloadMapStyle().then((next) => {
      if (live) setStyle(next)
    })
    return () => {
      live = false
    }
  }, [style])
  return style
}

/**
 * The app's light palette, the same values as screens-map.js. The ground
 * colour also backs the loading state. `relief` is how strongly the terrain
 * shading shows at country zoom.
 */
export const MAP_PALETTE = {
  // The landing-v2 "daylight" map: chalk ground, stone landuse, grey-blue
  // water, white roads and ink labels, so ink pins (60 kW+) and white pins
  // read as the legend says and volt is kept for the one selected pin.
  bg: '#EEECE5',
  water: '#D2D8D9',
  waterText: '#8D989B',
  park: '#E1E5D6',
  wood: '#E6E6DA',
  sand: '#ECE8DC',
  residential: '#E8E5DD',
  landuse: '#E6E3DA',
  building: '#E2DFD6',
  building3d: '#DAD6CB',
  boundary: '#A9A79F',
  motorway: '#FFFFFF',
  motorwayCase: '#D6D1C4',
  primary: '#FBFAF7',
  primaryCase: '#D6D1C4',
  secondary: '#FFFFFF',
  secondaryCase: '#DDD8CC',
  minor: '#FFFFFF',
  minorCase: '#E2DED3',
  path: '#FFFFFF',
  rail: '#C9C5BA',
  text: '#33363B',
  textSoft: '#5B5F66',
  poiText: '#5B5F66',
  roadText: '#7A7E85',
  halo: '#EEECE5',
  relief: 0.18,
}

type RoadKey =
  | 'rail' | 'path'
  | 'motorway' | 'primary' | 'secondary' | 'minor'
  | 'motorwayCase' | 'primaryCase' | 'secondaryCase' | 'minorCase'

/** Which palette colour a road line takes, read from its layer id. */
function roadKey(id: string): RoadKey {
  if (id.includes('rail')) return 'rail'
  if (id.includes('path_pedestrian')) return 'path'
  const cls = id.includes('motorway')
    ? 'motorway'
    : id.includes('trunk_primary')
      ? 'primary'
      : id.includes('secondary_tertiary') || id.includes('_link')
        ? 'secondary'
        : 'minor'
  return id.includes('casing') ? (`${cls}Case` as RoadKey) : cls
}

/**
 * Shops, places and street names shown one zoom step sooner than the base
 * style, so more of the city is named at every zoom.
 */
const EARLIER: Record<string, number> = {
  poi_r1: 14,
  poi_r7: 15,
  poi_r20: 16,
  'highway-name-minor': 14,
  'highway-name-major': 11.5,
  'highway-name-path': 15,
}

/**
 * Labels in English.
 *
 * OpenFreeMap styles draw each place as "latin name / local-script name".
 * Across the border that second line is Devanagari, so half the frame was
 * labelled in Hindi on a map for Pakistan. The tiles carry `name:en` and
 * `name:latin`, so every symbol layer whose text comes from a name is
 * rewritten to use them, falling back to the plain name only where neither
 * exists. Layers labelled from something else — road shields use `ref` — are
 * left alone.
 */
const ENGLISH_NAME: ExpressionSpecification = ['coalesce', ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']]

export const BUILDINGS_3D = 'plug-3d'

/**
 * Applies the brand look to a loaded liberty style: every colour is a paint
 * property, so it recolours in place without fetching the style or a tile
 * again.
 */
export function brandMap(map: MaplibreMap) {
  const c = MAP_PALETTE
  const paint = (id: string, prop: string, value: unknown) => {
    try {
      map.setPaintProperty(id, prop, value)
    } catch {
      // A property this layer does not have; leave it as the style drew it.
    }
  }

  for (const layer of map.getStyle()?.layers ?? []) {
    const { id, type } = layer
    const src = 'source-layer' in layer ? (layer['source-layer'] ?? '') : ''

    if (type === 'background') {
      paint(id, 'background-color', c.bg)
    } else if (type === 'raster') {
      // The relief shading under the country view, toned down to a hint.
      // Normally gone already (see prepareStyle); this only runs when the
      // style fell back to its URL and arrived with the raster still in it.
      paint(id, 'raster-opacity', ['interpolate', ['linear'], ['zoom'], 0, c.relief, 6, 0.04])
      paint(id, 'raster-saturation', -0.6)
    } else if (type === 'fill') {
      if (id === 'road_area_pattern' || id === 'landcover_wetland') continue
      const color =
        src === 'water' ? c.water
        : id === 'park' ? c.park
        : id === 'landcover_wood' || id === 'landcover_grass' ? c.wood
        : id === 'landcover_sand' ? c.sand
        : id === 'landcover_ice' ? c.bg
        : id === 'landuse_residential' ? c.residential
        : id === 'building' ? c.building
        : src === 'landuse' || src === 'aeroway' ? c.landuse
        : null
      if (color) {
        paint(id, 'fill-color', color)
        paint(id, 'fill-outline-color', color)
      }
    } else if (type === 'line') {
      if (src === 'waterway') paint(id, 'line-color', c.water)
      else if (src === 'boundary') paint(id, 'line-color', c.boundary)
      else if (id === 'park_outline') paint(id, 'line-color', c.park)
      else if (src === 'aeroway') paint(id, 'line-color', c.minor)
      else if (src === 'transportation') paint(id, 'line-color', c[roadKey(id)])
    } else if (type === 'fill-extrusion' && id !== BUILDINGS_3D) {
      // The base style's own 3D buildings; ours below grows in more gently.
      map.setLayoutProperty(id, 'visibility', 'none')
    } else if (type === 'symbol') {
      const field = map.getLayoutProperty(id, 'text-field') as unknown
      if (field === undefined || field === null) continue
      if (/"name|\{name/.test(JSON.stringify(field))) {
        try {
          map.setLayoutProperty(id, 'text-field', ENGLISH_NAME)
        } catch {
          // A layer the style does not let us restyle keeps its own labels.
        }
      }
      const color =
        src === 'place' ? (/country|city|town/.test(id) ? c.text : c.textSoft)
        : src === 'poi' || src === 'aerodrome_label' ? c.poiText
        : src === 'transportation_name' ? c.roadText
        : src === 'water_name' || src === 'waterway' ? c.waterText
        : null
      if (!color) continue
      // A solid, unblurred halo: crisp letters over roads and buildings.
      paint(id, 'text-color', color)
      paint(id, 'text-halo-color', c.halo)
      paint(id, 'text-halo-width', 1.6)
      paint(id, 'text-halo-blur', 0)
      const earlier = EARLIER[id]
      if (earlier !== undefined) map.setLayerZoomRange(id, earlier, 24)
    }
  }

  if (map.getLayer(BUILDINGS_3D)) paint(BUILDINGS_3D, 'fill-extrusion-color', c.building3d)

  // Buildings rise from street level: drawn from zoom 15, full height by 16.
  if (map.getLayer(BUILDINGS_3D) || !map.getSource('openmaptiles')) return
  const firstLabel = (map.getStyle()?.layers ?? []).find((layer) => layer.type === 'symbol')?.id
  map.addLayer(
    {
      id: BUILDINGS_3D,
      type: 'fill-extrusion',
      source: 'openmaptiles',
      'source-layer': 'building',
      minzoom: 15,
      paint: {
        'fill-extrusion-color': c.building3d,
        'fill-extrusion-height': [
          'interpolate', ['linear'], ['zoom'],
          15, 0,
          16, ['coalesce', ['get', 'render_height'], 8],
        ],
        'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
        'fill-extrusion-opacity': 0.82,
      },
    },
    firstLabel,
  )
}
