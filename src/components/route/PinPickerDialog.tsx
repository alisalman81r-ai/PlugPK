// src/components/route/PinPickerDialog.tsx
'use client'

import 'maplibre-gl/dist/maplibre-gl.css'

import { Loader2, LocateFixed, MapPin } from '@/components/ui/icons'
import * as React from 'react'
import { AttributionControl, Map, type MapRef } from 'react-map-gl/maplibre'

import { brandMap, MAP_PALETTE, useMapStyle } from '@/components/map/map-style'
import { PAKISTAN_BOUNDS } from '@/components/map/pakistan-bounds'
import { Dialog } from '@/components/ui/Dialog'
import { nameForPosition } from '@/lib/places'
import type { Coordinates } from '@/lib/types'
import { cn } from '@/lib/utils'

import { currentPosition, locateMessage } from './locate'

const PAKISTAN: [[number, number], [number, number]] = [
  [PAKISTAN_BOUNDS.west, PAKISTAN_BOUNDS.south],
  [PAKISTAN_BOUNDS.east, PAKISTAN_BOUNDS.north],
]

/**
 * Pick an exact spot on a map, for a route's start or end.
 *
 * The pin stays in the middle and the map moves under it, the way ride apps
 * do it: easier to place exactly than dragging a small marker, on a trackpad
 * or a phone alike. "Use this location" takes the point under the pin and
 * names it (nameForPosition), so the field reads like a place and the route
 * is planned from the exact point.
 */
export default function PinPickerDialog({
  open,
  onClose,
  onPick,
  start,
  title,
}: {
  open: boolean
  onClose: () => void
  onPick: (name: string) => void
  /** Where to open: the field's own spot if it has one, else the other field's. */
  start: Coordinates | null
  title: string
}) {
  const mapStyle = useMapStyle()
  const mapRef = React.useRef<MapRef>(null)
  const [center, setCenter] = React.useState<Coordinates | null>(start)
  const [zoom, setZoom] = React.useState(start ? 13 : 5)
  const [busy, setBusy] = React.useState<'locating' | 'naming' | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  // Each opening starts from the field's spot, not wherever it was left.
  React.useEffect(() => {
    if (!open) return
    setCenter(start)
    setZoom(start ? 13 : 5)
    setError(null)
    setBusy(null)
  }, [open, start])

  const locate = async () => {
    setError(null)
    setBusy('locating')
    try {
      const at = await currentPosition()
      mapRef.current?.flyTo({ center: [at.lng, at.lat], zoom: 15, duration: 900 })
    } catch (failure) {
      setError(locateMessage(failure))
    } finally {
      setBusy(null)
    }
  }

  const confirm = async () => {
    if (!center) return
    setBusy('naming')
    const name = await nameForPosition(center.lat, center.lng, 'Pinned location')
    setBusy(null)
    onPick(name)
  }

  // Far out, a pin covers a whole district: ask for a closer look first.
  const tooFar = zoom < 11

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description="Move the map so the pin sits exactly where you are going. Zoom in for a precise spot."
      className="sm:w-[min(760px,calc(100vw-32px))]"
    >
      <div className="relative h-[min(56vh,460px)] overflow-hidden rounded-[18px] border border-ink/10" style={{ backgroundColor: MAP_PALETTE.bg }}>
        {open && mapStyle ? (
          <Map
            ref={mapRef}
            initialViewState={
              start ? { longitude: start.lng, latitude: start.lat, zoom: 13 } : { bounds: PAKISTAN, fitBoundsOptions: { padding: 16 } }
            }
            mapStyle={mapStyle}
            attributionControl={false}
            minZoom={4}
            maxZoom={19}
            dragRotate={false}
            touchPitch={false}
            pitchWithRotate={false}
            renderWorldCopies={false}
            onLoad={(event) => {
              const map = event.target
              map.touchZoomRotate.disableRotation()
              brandMap(map)
              const c = map.getCenter()
              setCenter({ lat: c.lat, lng: c.lng })
              setZoom(map.getZoom())
            }}
            onMove={(event) => {
              setCenter({ lat: event.viewState.latitude, lng: event.viewState.longitude })
              setZoom(event.viewState.zoom)
            }}
            // A tap or click moves the spot there, as well as dragging.
            onClick={(event) => mapRef.current?.easeTo({ center: event.lngLat, duration: 400 })}
            style={{ width: '100%', height: '100%' }}
          >
            {/* OpenStreetMap data is ODbL-licensed, so the credit is required. */}
            <AttributionControl compact position="bottom-right" />
          </Map>
        ) : (
          <div className="grid h-full place-items-center text-sm text-muted">Loading the map…</div>
        )}

        {/* The pin, fixed in the middle; its point is the map's centre. */}
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-[2] -translate-x-1/2 -translate-y-full">
          <MapPin size={40} className="fill-volt text-ink drop-shadow-[0_6px_10px_rgba(11,12,14,.35)]" strokeWidth={1.6} />
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 z-[1] h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/40" />

        <button
          type="button"
          onClick={locate}
          disabled={busy !== null}
          className="absolute right-3 top-3 z-[3] inline-flex h-10 items-center gap-2 rounded-full border border-ink/10 bg-white px-3.5 text-[13px] font-semibold text-ink shadow-[0_8px_20px_-10px_rgba(11,12,14,.5)] transition-colors hover:bg-volt disabled:opacity-60"
        >
          {busy === 'locating' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={16} aria-hidden="true" />}
          My location
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="m-0 font-mono text-[12px] text-muted" aria-live="polite">
          {error ? (
            <span className="font-sans text-[13px] text-[#B42318]">{error}</span>
          ) : center ? (
            `${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`
          ) : (
            ''
          )}
          {!error && tooFar ? <span className="ml-2 font-sans text-[13px]">Zoom in to place it exactly.</span> : null}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full border border-ink/15 px-5 text-[14px] font-semibold text-ink transition-colors hover:bg-ink/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={!center || busy !== null}
            className={cn(
              'inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition-colors hover:bg-volt hover:text-ink',
              'disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {busy === 'naming' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <MapPin size={16} aria-hidden="true" />}
            Use this location
          </button>
        </div>
      </div>
    </Dialog>
  )
}
