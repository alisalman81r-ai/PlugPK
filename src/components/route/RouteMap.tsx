// src/components/route/RouteMap.tsx
'use client'

import 'maplibre-gl/dist/maplibre-gl.css'

import { ArrowRight, MapPin, Minus, Navigation2, Plus, X, Zap } from '@/components/ui/icons'
import type { FeatureCollection, LineString, Point } from 'geojson'
import Link from 'next/link'
import * as React from 'react'
import { AttributionControl, Layer, Map, Marker, Source, type MapRef } from 'react-map-gl/maplibre'

import { MAP_PALETTE, brandMap, useMapStyle } from '@/components/map/map-style'
import { MapLoadingMark } from '@/components/map/MapLoadingMark'
import { PAKISTAN_BOUNDS } from '@/components/map/pakistan-bounds'
import { LogoMark } from '@/components/ui/Logo'
import type { PlannedTrip } from '@/hooks/useRoutePlanner'
import { formatDuration as formatChargeDuration } from '@/lib/charging-time'
import { lookupPlace } from '@/lib/places'
import { prefersReduced } from '@/lib/gsap'
import type { PlanStop } from '@/lib/route-plan'
import { isChargeable } from '@/lib/station-status'
import type { Coordinates, Station } from '@/lib/types'
import { cn } from '@/lib/utils'
import { CONNECTOR_LABEL } from '@/components/map/filter-options'

export interface RouteMapProps {
  /** The plan on screen, if there is one. */
  trip: PlannedTrip | null
  /** The cities in the form, drawn as a preview before anything is planned. */
  origin: string
  destination: string
  /** Every listed charger, drawn faintly so the stops read against the network. */
  stations: Station[]
  /** Pixels covered by the planner panel (left, desktop) and sheet (bottom, phone). */
  padLeft: number
  padBottom: number
  /** A stop picked in the panel, with a counter so picking it again flies again. */
  focus: { order: number; n: number } | null
  /** A point to close in on (a nearby charger picked in the panel), with a counter. */
  flyTo: { lat: number; lng: number; n: number } | null
  /** Make a station a stop on the planned route, from its card on the map. */
  onAddStop?: (stationId: string) => void
  /** Take a station off the planned route, from its card on the map. */
  onRemoveStop?: (stationId: string) => void
  className?: string
}

/** A charger counts as on the way when it is this close to the road, km. */
const ON_THE_WAY_KM = 10

/**
 * Kilometres from a point to the nearest part of a road (a [lng, lat]
 * polyline), on a local flat projection — exact enough at these distances, and
 * cheap enough to run for every charger against a few thousand road points.
 */
function kmFromRoad(point: Coordinates, road: readonly [number, number][]): number {
  const kx = 111.32 * Math.cos((point.lat * Math.PI) / 180)
  const ky = 110.57
  const px = point.lng * kx
  const py = point.lat * ky
  let best = Infinity
  for (let i = 1; i < road.length; i++) {
    const [lng1, lat1] = road[i - 1]!
    const [lng2, lat2] = road[i]!
    const ax = lng1 * kx
    const ay = lat1 * ky
    const dx = lng2 * kx - ax
    const dy = lat2 * ky - ay
    const len = dx * dx + dy * dy
    const t = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0
    const d = Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
    if (d < best) best = d
  }
  return best
}

const PAKISTAN: [[number, number], [number, number]] = [
  [PAKISTAN_BOUNDS.west, PAKISTAN_BOUNDS.south],
  [PAKISTAN_BOUNDS.east, PAKISTAN_BOUNDS.north],
]

const ms = (duration: number) => (prefersReduced() ? 0 : duration)
/** How long a charger's hover card takes to fade out once the pointer leaves it. */
const CARD_FADE_MS = 140
const lngLat = (c: Coordinates): [number, number] => [c.lng, c.lat]

/** The road route through a plan's points, fetched from /api/route-geometry. */
type Road =
  | { key: string; state: 'loading' }
  | { key: string; state: 'ok'; coordinates: [number, number][] }
  | { key: string; state: 'failed' }

/**
 * The journey on the real map, full screen behind the planner panel.
 *
 *   - Every listed charger is a faint dot, so the plan reads against the
 *     network it was chosen from.
 *   - Before a plan, the two cities in the form are marked and joined by a
 *     dashed line, so the map answers the form as it is filled in.
 *   - With a plan, the route follows the roads — start, each stop, then the
 *     destination — as an ink-cased volt line (ember, stopping short, when the
 *     trip cannot be made). The roads come from OpenStreetMap through
 *     /api/route-geometry; if that fails the stops are joined by straight
 *     lines and the map says so.
 *   - Each stop wears a small plugpk tag. Hovering it shows the stop's details
 *     for as long as the pointer stays on the tag or the card; a click (or a
 *     tap) pins the card open until the map is clicked or Escape is pressed.
 */
export function RouteMap({
  trip,
  origin,
  destination,
  stations,
  padLeft,
  padBottom,
  focus,
  flyTo,
  onAddStop,
  onRemoveStop,
  className,
}: RouteMapProps) {
  const mapRef = React.useRef<MapRef | null>(null)
  // The trimmed style, fetched once per visit (see map-style.ts).
  const mapStyle = useMapStyle()
  const [loaded, setLoaded] = React.useState(false)

  // Any place in Pakistan: the plan's own ends, or (before a plan) wherever
  // the typed names are known to be — the city table or a picked suggestion.
  const a = trip ? trip.originCoords : lookupPlace(origin)
  const b = trip ? trip.destinationCoords : lookupPlace(destination)
  const stops = React.useMemo(() => trip?.plan.stops ?? [], [trip])
  const unreachable = trip?.plan.status === 'unreachable'

  const network = React.useMemo<FeatureCollection<Point>>(
    () => ({
      type: 'FeatureCollection',
      features: stations.filter(isChargeable).map((station) => ({
        type: 'Feature',
        properties: { id: station.id },
        geometry: { type: 'Point', coordinates: lngLat(station.coordinates) },
      })),
    }),
    [stations],
  )

  /* ── The road ───────────────────────────────────────────────────────── */

  // The plan's points in driving order, always to the destination: a trip that
  // cannot be made still shows its road, drawn in ember. Before a plan, the
  // two places in the form, so the road between them shows as soon as both
  // are known — never a straight line across the country.
  const waypoints = React.useMemo<[number, number][]>(
    () =>
      trip && a
        ? [lngLat(a), ...stops.map((stop) => lngLat(stop.station.coordinates)), ...(b ? [lngLat(b)] : [])]
        : !trip && a && b
          ? [lngLat(a), lngLat(b)]
          : [],
    // a and b are read by value: lookupPlace returns a new object each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [trip, stops, unreachable, a?.lat, a?.lng, b?.lat, b?.lng],
  )
  const roadKey = waypoints.map(([lng, lat]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';')
  const [road, setRoad] = React.useState<Road | null>(null)
  React.useEffect(() => {
    if (waypoints.length < 2 || waypoints.length > 12) {
      setRoad(waypoints.length > 12 ? { key: roadKey, state: 'failed' } : null)
      return
    }
    const abort = new AbortController()
    setRoad({ key: roadKey, state: 'loading' })
    fetch(`/api/route-geometry?c=${encodeURIComponent(roadKey)}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { coordinates: [number, number][] }) => setRoad({ key: roadKey, state: 'ok', coordinates: data.coordinates }))
      .catch(() => {
        if (!abort.signal.aborted) setRoad({ key: roadKey, state: 'failed' })
      })
    return () => abort.abort()
    // roadKey is the waypoints, spelled out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadKey])
  const current = road?.key === roadKey ? road : null

  const line = (coordinates: [number, number][]): FeatureCollection<LineString> => ({
    type: 'FeatureCollection',
    features: coordinates.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } }] : [],
  })
  // The road, as the routing service found it. Before a plan it is drawn in
  // ink (a preview); with a plan, in volt. Only if the road cannot be had are
  // the points joined by straight dashed lines, and the chip says so.
  const roadLine = current?.state === 'ok' ? current.coordinates : null
  const straight = current?.state === 'failed' ? waypoints : []
  const preview = line(!trip ? (roadLine ?? []) : [])
  const fallback = line(straight)
  const route = line(trip && roadLine ? roadLine : [])

  /* ── Chargers on the way ────────────────────────────────────────────── */

  // Every usable charger within ON_THE_WAY_KM of the road (or of the straight
  // lines, if the road could not be had), and how far off it each is.
  const corridor = roadLine ?? (straight.length > 1 ? straight : null)
  const onTheWay = React.useMemo(() => {
    if (!corridor) return new globalThis.Map<string, number>()
    const found = new globalThis.Map<string, number>()
    for (const station of stations) {
      if (!isChargeable(station)) continue
      const km = kmFromRoad(station.coordinates, corridor)
      if (km <= ON_THE_WAY_KM) found.set(station.id, Math.round(km * 10) / 10)
    }
    return found
  }, [corridor, stations])
  const stopIds = React.useMemo(() => new Set(stops.map((stop) => stop.station.id)), [stops])
  const added = React.useMemo(() => new Set(trip?.include ?? []), [trip])
  const wayStations = React.useMemo(
    () => stations.filter((station) => onTheWay.has(station.id) && !stopIds.has(station.id)),
    [stations, onTheWay, stopIds],
  )
  const byId = React.useMemo(() => new globalThis.Map(stations.map((station) => [station.id, station])), [stations])
  // The rest of the network stays as faint dots (still hoverable); the ones on
  // the way and the stops are drawn as markers instead.
  const dots = React.useMemo<FeatureCollection<Point>>(
    () => ({
      ...network,
      features: network.features.filter((f) => {
        const id = String(f.properties?.id ?? '')
        return !onTheWay.has(id) && !stopIds.has(id)
      }),
    }),
    [network, onTheWay, stopIds],
  )

  /* ── A charger's card (any charger that is not a stop) ──────────────── */

  // Hover shows it; a click pins it until the map is clicked or Escape. Leaving
  // a dot waits a moment before closing, so the pointer can cross onto the
  // card; leaving the card closes it at once. Either way it fades out.
  const [peek, setPeek] = React.useState<{ id: string; pinned: boolean } | null>(null)
  const [fading, setFading] = React.useState(false)
  const peekRef = React.useRef(peek)
  peekRef.current = peek
  const closeTimer = React.useRef<number | null>(null)
  const clearCloseTimer = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current)
    closeTimer.current = null
  }
  const keepPeek = () => {
    clearCloseTimer()
    setFading(false)
  }
  const hoverStation = (id: string) => {
    keepPeek()
    setPeek((prev) => (prev?.pinned ? prev : { id, pinned: false }))
  }
  // Fades the hover card out, then removes it. A pinned card stays.
  const fadeOutPeek = () => {
    clearCloseTimer()
    if (!peekRef.current || peekRef.current.pinned) return
    setFading(true)
    closeTimer.current = window.setTimeout(
      () => {
        closeTimer.current = null
        setFading(false)
        setPeek((prev) => (prev?.pinned ? prev : null))
      },
      ms(CARD_FADE_MS),
    )
  }
  const leaveStation = () => {
    // Already on its way out: a further move over the map must not push the
    // close back, which kept the card up for as long as the pointer moved.
    if (closeTimer.current) return
    closeTimer.current = window.setTimeout(fadeOutPeek, 220)
  }
  React.useEffect(() => clearCloseTimer, [])
  React.useEffect(() => {
    if (!peek) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPeek(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [peek])
  const peekStation = peek ? byId.get(peek.id) : undefined

  // A station just added opens as a stop once the new plan is drawn.
  const [justAdded, setJustAdded] = React.useState<string | null>(null)
  const addStop = (id: string) => {
    setPeek(null)
    setJustAdded(id)
    onAddStop?.(id)
  }
  const removeStop = (id: string) => {
    setPeek(null)
    onRemoveStop?.(id)
  }

  /* ── The camera ─────────────────────────────────────────────────────── */

  /* Frame what there is: the plan, or the two cities, or Pakistan. Keyed on
     the places themselves, so typing a third letter does not move the camera. */
  const frameKey = [a?.lat, a?.lng, b?.lat, b?.lng, trip?.id, stops.map((stop) => stop.station.id).join()].join('|')
  React.useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    const padding = { top: 90, right: 90, bottom: padBottom + 70, left: padLeft + 70 }
    const points = [a, b, ...stops.map((stop) => stop.station.coordinates)].filter((p): p is Coordinates => Boolean(p))
    if (points.length === 0) {
      map.fitBounds(PAKISTAN, { padding: { ...padding, top: 40, right: 40 }, duration: ms(900) })
      return
    }
    if (points.length === 1) {
      const [only] = points
      if (only) map.flyTo({ center: lngLat(only), zoom: 8, padding, duration: ms(1100) })
      return
    }
    const lngs = points.map((p) => p.lng)
    const lats = points.map((p) => p.lat)
    map.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding, maxZoom: 10, duration: ms(1300) },
    )
    // The places decide the frame; the panel's size is read as it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, loaded])

  // When the road arrives, frame the road itself (it can bow well outside the
  // box of its two ends), as a maps app does once a route is found.
  const fittedRoad = React.useRef<string | null>(null)
  React.useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !roadLine || fittedRoad.current === roadKey) return
    fittedRoad.current = roadKey
    let west = Infinity
    let south = Infinity
    let east = -Infinity
    let north = -Infinity
    for (const [lng, lat] of roadLine) {
      if (lng < west) west = lng
      if (lng > east) east = lng
      if (lat < south) south = lat
      if (lat > north) north = lat
    }
    map.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      { padding: { top: 90, right: 90, bottom: padBottom + 70, left: padLeft + 70 }, maxZoom: 12, duration: ms(1200) },
    )
    // roadKey names the road; the panel's size is read as it is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roadLine, loaded])

  /* ── The stop cards ─────────────────────────────────────────────────── */

  /** The stop whose card is open, and whether a click pinned it. */
  const [open, setOpen] = React.useState<{ order: number; pinned: boolean } | null>(null)
  React.useEffect(() => {
    // A station the driver just added: open its card as a stop, so they see
    // where it fits. If the plan could not use it, it stays a charger card.
    const stop = justAdded ? stops.find((s) => s.station.id === justAdded) : undefined
    setOpen(stop ? { order: stop.order, pinned: true } : null)
    if (justAdded) {
      if (!stop) setPeek({ id: justAdded, pinned: true })
      setJustAdded(null)
    }
    // Runs when a new plan arrives; justAdded is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip])
  React.useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // A stop picked in the panel: close in on it and open its card.
  React.useEffect(() => {
    const map = mapRef.current
    const stop = focus ? stops.find((s) => s.order === focus.order) : undefined
    if (!map || !stop) return
    setOpen(null)
    // The card opens once the camera has landed, so it measures where the tag
    // actually ends up rather than where it was mid-flight.
    map.once('moveend', () => setOpen({ order: stop.order, pinned: true }))
    map.flyTo({
      center: lngLat(stop.station.coordinates),
      zoom: 12.5,
      padding: { top: 260, right: 60, bottom: padBottom + 60, left: padLeft + 60 },
      duration: ms(1400),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus])

  // A nearby charger picked in the panel.
  React.useEffect(() => {
    const map = mapRef.current
    if (!map || !flyTo) return
    setOpen(null)
    map.flyTo({
      center: [flyTo.lng, flyTo.lat],
      zoom: 13,
      padding: { top: 60, right: 60, bottom: padBottom + 60, left: padLeft + 60 },
      duration: ms(1400),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyTo])

  const onWay = `${wayStations.length + stops.length} charger${wayStations.length + stops.length === 1 ? '' : 's'} on the way`
  const chip =
    current?.state === 'loading'
      ? 'Finding the road route…'
      : !trip
        ? current?.state === 'ok'
          ? `${onWay} · hover one for details`
          : current?.state === 'failed'
            ? 'Road route unavailable, straight line shown'
            : 'Dots are listed chargers'
        : current?.state === 'failed'
          ? `${stops.length} stop${stops.length === 1 ? '' : 's'} · road route unavailable, straight lines shown`
          : `${stops.length} stop${stops.length === 1 ? '' : 's'} · ${onWay} · click one to add it`

  return (
    <div className={cn('relative h-full w-full', className)} style={{ backgroundColor: MAP_PALETTE.bg }}>
      {mapStyle ? (
      <Map
        ref={mapRef}
        initialViewState={{ bounds: PAKISTAN, fitBoundsOptions: { padding: 16 } }}
        mapStyle={mapStyle}
        attributionControl={false}
        minZoom={3.5}
        maxZoom={18}
        dragRotate={false}
        touchPitch={false}
        pitchWithRotate={false}
        renderWorldCopies={false}
        pixelRatio={Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2)}
        interactiveLayerIds={['rt-network-dots']}
        onClick={(event) => {
          const id = event.features?.[0]?.properties?.id
          setOpen(null)
          setPeek(typeof id === 'string' ? { id, pinned: true } : null)
        }}
        onMouseMove={(event) => {
          // A move over a card or a marker bubbles up to the map too, which would
          // read the dot under the card: it closed the card, or switched it to
          // another charger, as the pointer crossed onto it. Only moves on the
          // map itself count; the card and markers have their own enter/leave.
          if (event.originalEvent.target !== event.target.getCanvas()) return
          const id = event.features?.[0]?.properties?.id
          event.target.getCanvas().style.cursor = typeof id === 'string' ? 'pointer' : ''
          if (typeof id === 'string') hoverStation(id)
          else if (peek && !peek.pinned && !onTheWay.has(peek.id)) leaveStation()
        }}
        // The same for leaving: the card sits inside the map, so every move between
        // its own parts also reaches the map as a "mouse out", and each one started
        // the close timer while the pointer was still on the card.
        onMouseLeave={(event) => {
          if (event.originalEvent.target === event.target.getCanvas()) leaveStation()
        }}
        onLoad={(event) => {
          const map = event.target
          map.touchZoomRotate.disableRotation()
          brandMap(map)
          map
            .getContainer()
            .querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')
            ?.classList.remove('maplibregl-compact-show')
          requestAnimationFrame(() => {
            map.resize()
            setLoaded(true)
          })
        }}
        style={{ width: '100%', height: '100%' }}
      >
        {/* OpenStreetMap data is ODbL-licensed, so the credit is required. */}
        <AttributionControl compact position="bottom-right" />

        <Source id="rt-network" type="geojson" data={dots}>
          <Layer
            id="rt-network-dots"
            type="circle"
            paint={{
              'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3, 10, 5.5],
              'circle-color': '#0B0C0E',
              'circle-opacity': 0.4,
              'circle-stroke-color': '#D4FF3A',
              'circle-stroke-width': 1,
              'circle-stroke-opacity': 0.6,
            }}
          />
        </Source>

        {/* Before a plan: the road between the two places, in ink on a white casing. */}
        <Source id="rt-preview" type="geojson" data={preview}>
          <Layer id="rt-preview-case" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#FFFFFF', 'line-width': 9, 'line-opacity': 0.9 }} />
          <Layer id="rt-preview-line" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#0B0C0E', 'line-width': 4.5, 'line-opacity': 0.85 }} />
        </Source>

        {/* Only when the road could not be had: the points joined straight, dashed. */}
        <Source id="rt-fallback" type="geojson" data={fallback}>
          <Layer
            id="rt-fallback-line"
            type="line"
            layout={{ 'line-cap': 'round' }}
            paint={{ 'line-color': unreachable ? '#FF5A1F' : '#0B0C0E', 'line-opacity': 0.6, 'line-width': 2.5, 'line-dasharray': [1.5, 2.5] }}
          />
        </Source>

        <Source id="rt-route" type="geojson" data={route}>
          <Layer id="rt-route-glow" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': unreachable ? '#FF5A1F' : '#D4FF3A', 'line-width': 16, 'line-opacity': 0.35, 'line-blur': 6 }} />
          <Layer id="rt-route-case" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': '#0B0C0E', 'line-width': 8 }} />
          <Layer id="rt-route-core" type="line" layout={{ 'line-cap': 'round', 'line-join': 'round' }} paint={{ 'line-color': unreachable ? '#FF5A1F' : '#D4FF3A', 'line-width': 4 }} />
        </Source>

        {loaded && a ? (
          <Marker longitude={a.lng} latitude={a.lat} anchor="center">
            <CityMarker label={trip?.origin ?? origin} tone="start" />
          </Marker>
        ) : null}
        {loaded && b ? (
          <Marker longitude={b.lng} latitude={b.lat} anchor="center">
            <CityMarker label={trip?.destination ?? destination} tone={unreachable ? 'missed' : 'end'} />
          </Marker>
        ) : null}
        {/* Every charger on the way that is not a stop: smaller, dark, one click from being added. */}
        {loaded
          ? wayStations.map((station) => {
              const active = peek?.id === station.id
              return (
                <Marker
                  key={`way-${station.id}`}
                  longitude={station.coordinates.lng}
                  latitude={station.coordinates.lat}
                  anchor="center"
                  style={{ zIndex: active ? 15 : 1 }}
                  onClick={(event) => {
                    event.originalEvent.stopPropagation()
                    setOpen(null)
                    setPeek((prev) => (prev?.id === station.id && prev.pinned ? null : { id: station.id, pinned: true }))
                  }}
                >
                  <span className="block" onMouseEnter={() => hoverStation(station.id)} onMouseLeave={leaveStation}>
                    <WayTag station={station} offKm={onTheWay.get(station.id) ?? 0} active={active} />
                  </span>
                </Marker>
              )
            })
          : null}

        {/* The card of the charger hovered or clicked (stops have their own). */}
        {loaded && peek && peekStation && !stopIds.has(peekStation.id) ? (
          <Marker
            longitude={peekStation.coordinates.lng}
            latitude={peekStation.coordinates.lat}
            anchor="center"
            style={{ zIndex: 30 }}
            onClick={(event) => event.originalEvent.stopPropagation()}
          >
            <CardPlacement
              key={peekStation.id}
              fading={fading && !peek.pinned}
              onMouseEnter={keepPeek}
              onMouseLeave={() => (peek.pinned ? undefined : fadeOutPeek())}
            >
              <StationCard
                station={peekStation}
                offKm={onTheWay.get(peekStation.id) ?? null}
                pinned={peek.pinned}
                planned={Boolean(trip)}
                added={added.has(peekStation.id)}
                onAdd={onAddStop ? () => addStop(peekStation.id) : undefined}
                onRemove={onRemoveStop ? () => removeStop(peekStation.id) : undefined}
                onClose={() => setPeek(null)}
              />
            </CardPlacement>
          </Marker>
        ) : null}
        {loaded
          ? stops.map((stop, index) => {
              const isOpen = open?.order === stop.order
              const previous = index === 0 ? trip?.origin : stops[index - 1]?.station.name
              return (
                <Marker
                  key={`${stop.station.id}-${stop.order}`}
                  longitude={stop.station.coordinates.lng}
                  latitude={stop.station.coordinates.lat}
                  anchor="center"
                  style={{ zIndex: isOpen ? 20 : 2 }}
                  onClick={(event) => {
                    // The map must not hear this click and close the card.
                    event.originalEvent.stopPropagation()
                    // Clicks inside the card (its buttons and links) are the card's own.
                    if ((event.originalEvent.target as HTMLElement).closest('[data-stop-card]')) return
                    setOpen((prev) => (prev?.order === stop.order && prev.pinned ? null : { order: stop.order, pinned: true }))
                  }}
                >
                  <span
                    className="relative block"
                    onMouseEnter={() => {
                      setPeek((prev) => (prev?.pinned ? prev : null))
                      setOpen((prev) => (prev?.pinned ? prev : { order: stop.order, pinned: false }))
                    }}
                    onMouseLeave={() => setOpen((prev) => (prev && !prev.pinned && prev.order === stop.order ? null : prev))}
                  >
                    {isOpen ? (
                      <StopCard
                        stop={stop}
                        total={stops.length}
                        previous={previous ?? ''}
                        pinned={open?.pinned ?? false}
                        added={added.has(stop.station.id)}
                        onRemove={
                          onRemoveStop
                            ? () => {
                                setOpen(null)
                                removeStop(stop.station.id)
                              }
                            : undefined
                        }
                        onClose={() => setOpen(null)}
                      />
                    ) : null}
                    <StopTag stop={stop} open={isOpen} />
                  </span>
                </Marker>
              )
            })
          : null}
      </Map>
      ) : null}

      {/* What the line is, said where it is drawn. */}
      <p
        aria-live="polite"
        className="pointer-events-none absolute right-3 top-3 z-10 max-w-[calc(100%-24px)] rounded-full border border-ink/10 bg-paper/95 px-3.5 py-2 font-mono text-[11px] font-semibold text-ink shadow-e1 lg:right-4 lg:top-4"
      >
        {current?.state === 'loading' ? (
          <span aria-hidden="true" className="mr-2 inline-block h-2.5 w-2.5 animate-spin rounded-full border-2 border-ink border-t-transparent align-[-1px]" />
        ) : null}
        {chip}
      </p>

      <div className="absolute bottom-10 right-3 z-10 grid gap-1.5 lg:right-4" style={{ marginBottom: padBottom }}>
        <ZoomButton label="Zoom in" onClick={() => mapRef.current?.zoomIn()}>
          <Plus size={18} aria-hidden="true" />
        </ZoomButton>
        <ZoomButton label="Zoom out" onClick={() => mapRef.current?.zoomOut()}>
          <Minus size={18} aria-hidden="true" />
        </ZoomButton>
      </div>

      <MapLoadingMark done={loaded} />
    </div>
  )
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-[14px] border border-ink/10 bg-white text-ink shadow-e1 transition-colors hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
    >
      {children}
    </button>
  )
}

/** The start (green), the destination (ember) or a destination not reached (ember with a cross), named. */
function CityMarker({ label, tone }: { label: string; tone: 'start' | 'end' | 'missed' }) {
  return (
    <span className="relative flex items-center">
      <span
        className={cn(
          'grid h-[22px] w-[22px] place-items-center rounded-full border-[3px] border-white shadow-[0_6px_16px_-4px_rgba(11,12,14,.55)]',
          tone === 'start' ? 'bg-[#35D07F]' : 'bg-ember',
        )}
      >
        {tone === 'missed' ? <X size={10} className="text-white" strokeWidth={3} aria-hidden="true" /> : null}
      </span>
      <span className="absolute left-[calc(100%+8px)] whitespace-nowrap rounded-full bg-ink px-2.5 py-1 text-[12px] font-semibold text-white shadow-e2">
        {label}
      </span>
    </span>
  )
}

/**
 * A charging stop's tag: the plugpk mark alone — no ring, no pointer — set
 * on the station, lifted by a soft volt glow and a shadow, with a glassy
 * sheen across its top. Hover lifts it; an open card brightens the glow. The
 * stop's number is in its card and its accessible name.
 */
function StopTag({ stop, open }: { stop: PlanStop<Station>; open: boolean }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`Stop ${stop.order}: ${stop.station.name}. Arrive on ${stop.arrivalBatteryPercent}%, charge ${
        stop.chargingTimeMinutes !== null ? `about ${formatChargeDuration(stop.chargingTimeMinutes)}` : 'for an unknown time'
      }. Show details`}
      className={cn(
        'group relative grid cursor-pointer place-items-center rounded-[9px] focus-visible:outline-none',
        '[transition:transform_.35s_cubic-bezier(.34,1.56,.64,1),box-shadow_.35s_ease] motion-reduce:transition-none',
        open
          ? '-translate-y-[2px] scale-[1.15] shadow-[0_10px_22px_-6px_rgba(11,12,14,.55),0_0_0_5px_rgba(212,255,58,.28),0_0_28px_6px_rgba(212,255,58,.55)]'
          : 'shadow-[0_8px_18px_-6px_rgba(11,12,14,.5),0_0_16px_2px_rgba(212,255,58,.45)] hover:-translate-y-[2px] hover:scale-[1.1] hover:shadow-[0_10px_22px_-6px_rgba(11,12,14,.55),0_0_24px_4px_rgba(212,255,58,.6)]',
        'focus-visible:shadow-[0_0_0_3px_#0B0C0E,0_0_0_6px_rgba(212,255,58,.7)]',
      )}
    >
      <LogoMark className="h-[30px] w-[30px]" />
      {/* The sheen: light falling on the top of the tile. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[9px] bg-[linear-gradient(160deg,rgba(255,255,255,.5)_0%,rgba(255,255,255,.08)_42%,transparent_60%)] mix-blend-soft-light"
      />
    </button>
  )
}

/**
 * A stop's details, above its tag: the charge it arrives on and leaves on,
 * the estimated time on the charger, the charger itself, and the two next
 * steps. The transparent padding under the card bridges the gap to the tag,
 * so the pointer can travel from one to the other without the card closing.
 */
function StopCard({
  stop,
  total,
  previous,
  pinned,
  added,
  onRemove,
  onClose,
}: {
  stop: PlanStop<Station>
  total: number
  previous: string
  pinned: boolean
  /** The driver added this stop by hand. */
  added: boolean
  onRemove?: () => void
  onClose: () => void
}) {
  const { station } = stop
  const plugs = [...new Set(station.connectors.map((connector) => CONNECTOR_LABEL[connector.type] ?? connector.type))]
  const low = stop.arrivalBatteryPercent < 15
  const ref = React.useRef<HTMLDivElement>(null)
  const wrapRef = React.useRef<HTMLDivElement>(null)
  /** Where the card sits: below the tag when there is no room above, and nudged to stay inside the map. */
  const [place, setPlace] = React.useState<{ below: boolean; dx: number }>({ below: false, dx: 0 })

  React.useLayoutEffect(() => {
    const wrap = wrapRef.current
    const frame = wrap?.closest('.maplibregl-map')?.getBoundingClientRect()
    if (!wrap || !frame) return
    const box = wrap.getBoundingClientRect()
    const below = box.top < frame.top + 8
    const dx = Math.max(0, frame.left + 8 - box.left) + Math.min(0, frame.right - 8 - box.right)
    if (below || dx) setPlace({ below, dx })
  }, [])

  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el || prefersReduced() || typeof el.animate !== 'function') return
    el.animate([{ opacity: 0, transform: `translateY(${place.below ? -6 : 6}px) scale(.97)` }, { opacity: 1, transform: 'none' }], {
      duration: 220,
      easing: 'cubic-bezier(.16,1,.3,1)',
    })
  }, [place.below])

  return (
    <div
      ref={wrapRef}
      data-stop-card=""
      style={{ marginLeft: place.dx }}
      className={cn(
        'absolute left-1/2 w-[280px] -translate-x-1/2 cursor-default text-left',
        // The padding bridges the gap to the tag, so the pointer can cross it.
        place.below ? 'top-full pt-2.5' : 'bottom-full pb-2.5',
      )}
    >
      <div
        ref={ref}
        role="dialog"
        aria-label={`Stop ${stop.order}: ${station.name}`}
        className="relative overflow-hidden rounded-[20px] border border-white/10 bg-[#0E1012]/[0.96] p-3.5 text-white shadow-[0_24px_60px_-18px_rgba(11,12,14,.85)] backdrop-blur-xl"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_0%_0%,rgba(212,255,58,.16),transparent_60%)]" />

        <div className="relative flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-volt">
            <LogoMark className="h-3.5 w-3.5" />
            Stop {stop.order} of {total}
            {added ? (
              <span className="rounded-full bg-volt/15 px-1.5 py-0.5 text-[9px] tracking-[0.08em] text-volt">Your stop</span>
            ) : null}
          </span>
          {pinned ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="grid h-7 w-7 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
            >
              <X size={14} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <p className="relative mt-1.5 text-[15px] font-semibold leading-snug">{station.name}</p>
        <p className="relative mt-0.5 flex items-center gap-1 text-[12.5px] text-white/50">
          <MapPin size={12} className="shrink-0" aria-hidden="true" />
          <span className="truncate">
            {station.address.area}, {station.address.city}
          </span>
        </p>

        {/* The three figures a driver plans around. */}
        <dl className="relative mt-3 grid grid-cols-3 gap-1.5">
          <Figure label="Arrive at" value={`${Math.round(stop.arrivalBatteryPercent)}%`} tone={low ? 'low' : 'plain'} />
          <Figure label="Charge to" value={`${Math.round(stop.departureBatteryPercent)}%`} tone="volt" />
          <Figure
            label="Charging"
            value={stop.chargingTimeMinutes !== null ? `~${formatChargeDuration(stop.chargingTimeMinutes)}` : '—'}
            tone="plain"
          />
        </dl>

        <p className="relative mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11.5px] text-white/55">
          <span className="inline-flex items-center gap-1 text-white">
            <Zap size={12} className="fill-volt text-volt" aria-hidden="true" />
            {stop.chargeKw} kW {stop.mode.toUpperCase()}
          </span>
          {plugs.length ? <span>· {plugs.join(' · ')}</span> : null}
          {stop.distanceFromPreviousKm > 0.5 ? (
            <span>
              · {Math.round(stop.distanceFromPreviousKm).toLocaleString('en-PK')} km from {previous}
            </span>
          ) : null}
        </p>

        {stop.note ? (
          <p className="relative mt-2.5 rounded-xl border border-amber-300/25 bg-amber-300/10 px-2.5 py-2 text-[12px] leading-[1.45] text-amber-100">
            {stop.note}
          </p>
        ) : null}

        <div className="relative mt-3 grid grid-cols-2 gap-2">
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-volt text-[13px] font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            <Navigation2 size={14} aria-hidden="true" />
            Directions
          </a>
          <Link
            href={`/station/${station.slug}`}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/15 text-[13px] font-semibold text-white transition-colors hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
          >
            Station
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>

        {onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="relative mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#FF8A5C]/35 text-[13px] font-semibold text-[#FF9B7A] transition-colors hover:border-[#FF8A5C] hover:bg-[#FF5A1F]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A5C]"
          >
            <Minus size={14} aria-hidden="true" />
            Remove from route
          </button>
        ) : null}

        <p className="relative mt-2.5 text-[11px] leading-[1.45] text-white/35">Estimate for your car; call ahead, plugpk cannot see if a charger is free.</p>
      </div>
    </div>
  )
}

function Figure({ label, value, tone }: { label: string; value: string; tone: 'plain' | 'volt' | 'low' }) {
  return (
    <div className="flex flex-col-reverse rounded-[12px] border border-white/[0.07] bg-white/[0.05] px-2 py-2">
      <dt className="mt-1 whitespace-nowrap font-mono text-[9px] font-semibold uppercase tracking-[0.08em] text-white/45">{label}</dt>
      <dd
        className={cn(
          'whitespace-nowrap font-mono text-[15px] font-bold leading-none tracking-[-0.02em] tabular-nums',
          tone === 'volt' ? 'text-volt' : tone === 'low' ? 'text-[#FF8A5C]' : 'text-white',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

/**
 * Puts a card above its marker, or below it when there is no room above (a
 * charger near the top of the map), and nudges it sideways to stay inside the
 * map. The padding bridges the gap to the marker, so the pointer can cross it.
 */
function CardPlacement({
  children,
  fading = false,
  onMouseEnter,
  onMouseLeave,
}: {
  children: React.ReactNode
  /** On its way out: fades and settles back slightly before it is removed. */
  fading?: boolean
  onMouseEnter: () => void
  onMouseLeave: () => void
}) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [place, setPlace] = React.useState<{ below: boolean; dx: number }>({ below: false, dx: 0 })
  const [measured, setMeasured] = React.useState(false)
  React.useEffect(() => {
    // The card mounts with its marker, which react-map-gl puts on the map only
    // in its own effect: measure a frame later, once the marker is placed.
    const raf = requestAnimationFrame(() => {
      const wrap = ref.current
      const frame = wrap?.closest('.maplibregl-map')?.getBoundingClientRect()
      if (wrap && frame) {
        const box = wrap.getBoundingClientRect()
        // The top 80px sit under the floating navbar's shadow and the status chip.
        const below = box.top < frame.top + 80
        const dx = Math.max(0, frame.left + 8 - box.left) + Math.min(0, frame.right - 8 - box.right)
        if (below || dx) setPlace({ below, dx })
      }
      setMeasured(true)
    })
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div
      ref={ref}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        marginLeft: place.dx,
        visibility: measured ? 'visible' : 'hidden',
        opacity: fading ? 0 : 1,
        scale: fading ? '0.97' : '1',
        transition: `opacity ${CARD_FADE_MS}ms ease-out, scale ${CARD_FADE_MS}ms ease-out`,
      }}
      className={cn('absolute left-1/2 -translate-x-1/2 cursor-default', place.below ? 'top-full pt-4' : 'bottom-full pb-4')}
    >
      {children}
    </div>
  )
}

/**
 * A charger on the way that is not a stop: the plugpk mark, smaller and dark,
 * so the stops (volt-lit) read first. Hover or click opens its card.
 */
function WayTag({ station, offKm, active }: { station: Station; offKm: number; active: boolean }) {
  return (
    <button
      type="button"
      aria-label={`Charger on the way: ${station.name}, ${offKm} km off the road. Show details`}
      className={cn(
        'grid cursor-pointer place-items-center rounded-[7px] focus-visible:outline-none',
        '[transition:transform_.3s_cubic-bezier(.34,1.56,.64,1),box-shadow_.3s_ease] motion-reduce:transition-none',
        active
          ? 'scale-[1.2] shadow-[0_8px_18px_-6px_rgba(11,12,14,.6),0_0_0_3px_rgba(212,255,58,.55)]'
          : 'shadow-[0_6px_14px_-4px_rgba(11,12,14,.55)] hover:scale-[1.15]',
        'focus-visible:shadow-[0_0_0_3px_#0B0C0E,0_0_0_6px_rgba(212,255,58,.7)]',
      )}
    >
      <LogoMark className="h-[22px] w-[22px]" color="#0B0C0E" boltColor="#D4FF3A" />
    </button>
  )
}

/**
 * Any charger's card that is not a stop: what it is, how far off the road,
 * its sockets, and — once a route is planned — the button that makes it a
 * stop (or takes back one the plan could not use).
 */
function StationCard({
  station,
  offKm,
  pinned,
  planned,
  added,
  onAdd,
  onRemove,
  onClose,
}: {
  station: Station
  /** Km off the road, for a charger on the way; null for one elsewhere. */
  offKm: number | null
  pinned: boolean
  /** A route is planned, so the charger can be added to it. */
  planned: boolean
  /** The driver added it, but the plan could not use it. */
  added: boolean
  onAdd?: () => void
  onRemove?: () => void
  onClose: () => void
}) {
  const sockets = station.connectors.reduce<Record<string, number>>((acc, connector) => {
    const label = CONNECTOR_LABEL[connector.type] ?? connector.type
    acc[label] = Math.max(acc[label] ?? 0, connector.maxPowerKw || 0)
    return acc
  }, {})
  const maxKw = Math.max(0, ...station.connectors.map((connector) => connector.maxPowerKw || 0))
  const ref = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el || prefersReduced() || typeof el.animate !== 'function') return
    el.animate([{ opacity: 0, transform: 'translateY(6px) scale(.97)' }, { opacity: 1, transform: 'none' }], {
      duration: 200,
      easing: 'cubic-bezier(.16,1,.3,1)',
    })
  }, [station.id])

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={`Charger: ${station.name}`}
      className="relative w-[272px] cursor-default overflow-hidden rounded-[20px] border border-white/10 bg-[#0E1012]/[0.96] p-3.5 text-left text-white shadow-[0_24px_60px_-18px_rgba(11,12,14,.85)] backdrop-blur-xl"
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_0%_0%,rgba(212,255,58,.12),transparent_60%)]" />

      <div className="relative flex items-center justify-between gap-2">
        <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/55">
          {offKm !== null ? (offKm < 0.5 ? 'On your route' : `${offKm} km off your route`) : 'Charger'}
        </span>
        {pinned ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-7 w-7 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
          >
            <X size={14} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <p className="relative mt-1.5 text-[15px] font-semibold leading-snug">{station.name}</p>
      <p className="relative mt-0.5 flex items-center gap-1 text-[12.5px] text-white/50">
        <MapPin size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{[station.address.area, station.address.city].filter(Boolean).join(', ')}</span>
      </p>

      <div className="relative mt-2.5 flex flex-wrap gap-1.5">
        {maxKw > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-volt/15 px-2 py-1 font-mono text-[11px] font-semibold text-volt">
            <Zap size={11} className="fill-volt" aria-hidden="true" />
            Up to {maxKw} kW
          </span>
        ) : null}
        {Object.entries(sockets).map(([label, kw]) => (
          <span key={label} className="rounded-full border border-white/10 px-2 py-1 font-mono text-[11px] text-white/70">
            {label}
            {kw ? ` · ${kw} kW` : ''}
          </span>
        ))}
      </div>

      {added ? (
        <p className="relative mt-2.5 rounded-xl border border-amber-300/25 bg-amber-300/10 px-2.5 py-2 text-[12px] leading-[1.45] text-amber-100">
          You added this, but the plan could not stop here. The panel says why.
        </p>
      ) : null}

      <div className="relative mt-3 grid gap-2">
        {planned && added && onRemove ? (
          <button
            type="button"
            onClick={onRemove}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#FF8A5C]/35 text-[13px] font-semibold text-[#FF9B7A] transition-colors hover:border-[#FF8A5C] hover:bg-[#FF5A1F]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A5C]"
          >
            <Minus size={14} aria-hidden="true" />
            Remove from my stops
          </button>
        ) : planned && onAdd ? (
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-volt text-[13.5px] font-semibold text-ink shadow-[0_8px_20px_-8px_rgba(212,255,58,.6)] transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            <Plus size={15} aria-hidden="true" />
            Add this station to my route
          </button>
        ) : (
          <p className="m-0 text-[12px] leading-[1.45] text-white/45">Plan the route to add this charger as a stop.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/15 text-[13px] font-semibold text-white transition-colors hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
          >
            <Navigation2 size={14} aria-hidden="true" />
            Directions
          </a>
          <Link
            href={`/station/${station.slug}`}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/15 text-[13px] font-semibold text-white transition-colors hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
          >
            Station
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
