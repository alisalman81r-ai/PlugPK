// src/components/map/MapExplorer.tsx
'use client'

import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { MapControls } from '@/components/map/MapControls'
import { MapLoadingMark } from '@/components/map/MapLoadingMark'
import { MapSearchBar } from '@/components/map/MapSearchBar'
import { StationDock } from '@/components/map/StationDock'
import { PIN_LEGEND, STATUS_LEGEND } from '@/components/map/StationPin'
import { StationPreviewCard } from '@/components/map/StationPreviewCard'
import { GLASS_FRAME } from '@/components/map/glass'
import { MAP_STAGE, PANEL_GUTTER, PANEL_WIDTH } from '@/components/map/layout'
import { usePopIn } from '@/components/map/motion'
import { LocateFixed, Navigation2, PanelLeftOpen, Zap } from '@/components/ui/icons'
import { sheetTransform, useSheet } from '@/hooks/useSheet'
import { useStations } from '@/hooks/useStations'
import { FAST_CHARGER_KW } from '@/lib/charging'
import { isChargeable } from '@/lib/station-status'
import type { Station } from '@/lib/types'
import { cn, formatDistance, getMaxPower } from '@/lib/utils'

/**
 * The map page's interactive half. The page itself is a Server Component that
 * reads the listings from the database and hands them in as `stations`.
 *
 * ── Layout ─────────────────────────────────────────────────────────────
 *
 * The map is the page: it fills the screen under the navbar.
 *
 *   - Desktop: one panel down the left (StationDock) holds the search, the
 *     filters, the cities and the list, so the map itself stays clear. It
 *     folds away to a small button for the whole map. The camera is padded by
 *     the panel's width, so nothing is ever framed underneath it.
 *   - Phone: the search floats over the top of the map and the same panel is
 *     a sheet at the bottom — lowered, it shows the count and the cities;
 *     dragged or tapped up, the filters and the list. Picking a station
 *     lowers it out of the way of the station's card.
 *   - Over the map: the legend and locate button, and a "nearest charger"
 *     card that first offers to find you, then names the closest station
 *     you can charge at, with directions.
 */

// Dynamic import prevents SSR issues: both map SDKs need `window`.
const MapView = dynamic(() => import('@/components/map/MapView').then((mod) => mod.MapView), {
  ssr: false,
  loading: () => <MapLoadingMark />,
})

/** The two legend entries' swatches: the same disc the pins carry. */
const LEGEND_SWATCH: Record<(typeof PIN_LEGEND)[number]['key'], string> = {
  fast: 'bg-ink text-volt',
  standard: 'bg-white text-ink shadow-[inset_0_0_0_1.5px_rgba(11,12,14,.35)]',
}

/** How much of the lowered sheet shows: its grab zone, title and city rail. */
const SHEET_PEEK = 178

/** The selected station's card rises in (page-map.js openPopup); keyed by station. */
function PopIn({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  usePopIn(ref)
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  )
}

/** lg and up, live. False on the server and first paint: the classes carry the layout until then. */
function useIsDesktop() {
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)')
    const update = () => setDesktop(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desktop
}

export interface MapExplorerProps {
  /** Database stations plus approved business listings, from the server page. */
  stations: Station[]
}

/**
 * useSearchParams forces this subtree to render on the client, so the page
 * wraps it in its own Suspense boundary rather than opting the whole route out
 * of static rendering.
 */
export function MapExplorer({ stations: allStations }: MapExplorerProps) {
  const searchParams = useSearchParams()
  const {
    stations,
    filters,
    selectedStation,
    setSelectedStation,
    updateFilter,
    resetFilters,
    activeFilterCount,
    searchQuery,
    setSearchQuery,
    userLocation,
    locate,
    stationsWithDistance,
    filteredStations,
    cityCounts,
    plugCounts,
    speedCounts,
    nowCounts,
    priceCounts,
  } = useStations({ stations: allStations, initialQuery: searchParams.get('q') ?? '' })

  const isDesktop = useIsDesktop()
  const [dockOpen, setDockOpen] = useState(true)
  const sheet = useSheet()
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [isLocating, setIsLocating] = useState(false)

  /* The phone's floating search: its height, so the raised sheet stops short of it. */
  const topRef = useRef<HTMLDivElement>(null)
  const [topH, setTopH] = useState(72)
  useEffect(() => {
    const node = topRef.current
    if (!node) return
    const observer = new ResizeObserver(() => setTopH(Math.round(node.getBoundingClientRect().height)))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  /*
    ── The map boots after the page is usable, not before ──────────────

    Measured on a production build, starting WebGL with the page spent 4.3s
    in long tasks, during which the filters and the header's links were on
    screen and dead. So the chunk mounts once the browser is idle (2s at the
    latest); touching the map says what the visitor wants and skips the wait.
  */
  const [isMapReady, setIsMapReady] = useState(false)
  useEffect(() => {
    if (isMapReady) return
    // Safari has no requestIdleCallback; a short timer stands in.
    const idle =
      typeof window.requestIdleCallback === 'function'
        ? window.requestIdleCallback(() => setIsMapReady(true), { timeout: 2000 })
        : window.setTimeout(() => setIsMapReady(true), 600)
    return () => {
      if (typeof window.cancelIdleCallback === 'function' && typeof idle === 'number') window.cancelIdleCallback(idle)
      else window.clearTimeout(idle as number)
    }
  }, [isMapReady])
  const bootMapNow = useCallback(() => setIsMapReady(true), [])

  const handleNavigate = useCallback((station: Station) => {
    window.open(
      `https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`,
      '_blank',
      'noopener,noreferrer',
    )
  }, [])

  /** Asks for a position and sorts by it; the spinner stops either way. */
  const handleLocateMe = useCallback(() => {
    setIsLocating(true)
    locate(() => setIsLocating(false))
  }, [locate])

  /** A row, a pin or a search suggestion: fly to it, and lower the phone's sheet out of its way. */
  const handleSelect = useCallback(
    (station: Station) => {
      setSelectedStation(station)
      sheet.setOpen(false)
      bootMapNow()
    },
    [setSelectedStation, sheet, bootMapNow],
  )

  // page-map.js: Escape puts the selection down.
  useEffect(() => {
    if (!selectedStation) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedStation(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [selectedStation, setSelectedStation])

  /** A shared ?q= link opens the map on what it matches, not the whole country. */
  const [fitOnLoad] = useState(() => Boolean(searchParams.get('q')?.trim()))

  const selectedWithDistance = selectedStation
    ? stationsWithDistance.find((item) => item.id === selectedStation.id)
    : undefined

  /** The closest station that can be charged at today, once there is a position. */
  const nearest = useMemo(
    () => (userLocation ? stationsWithDistance.find((station) => isChargeable(station)) ?? null : null),
    [userLocation, stationsWithDistance],
  )

  const sideOpen = isDesktop && dockOpen

  const search = (variant: 'side' | 'float') => (
    <MapSearchBar
      value={searchQuery}
      onChange={setSearchQuery}
      onClear={() => setSearchQuery('')}
      resultCount={filteredStations.length}
      onSelectStation={handleSelect}
      onSubmit={() => (document.activeElement as HTMLElement | null)?.blur()}
      stations={stations}
      idPrefix={`map-search-${variant}`}
      variant={variant === 'side' ? 'glass' : 'bar'}
    />
  )

  const dockShared = {
    stations: stationsWithDistance,
    totalCount: stations.length,
    selectedStation,
    onSelect: handleSelect,
    onHover: setHoverId,
    onNavigate: handleNavigate,
    filters,
    onUpdateFilter: updateFilter,
    activeFilterCount,
    onResetFilters: resetFilters,
    cityCounts,
    plugCounts,
    speedCounts,
    nowCounts,
    priceCounts,
    hasUserLocation: userLocation !== null,
    onLocate: handleLocateMe,
    isLocating,
  }

  /* The sheet: lowered to its peek, raised to under the search, or out of
     sight while a station's card has the bottom of the screen. */

  return (
    <section
      data-theme="light"
      aria-label="Charging map"
      style={{ '--panel-w': `${PANEL_WIDTH}px`, '--top-h': `${topH}px` } as CSSProperties}
      className={cn('relative isolate overflow-hidden bg-[#ECEAE3]', MAP_STAGE)}
    >
      <h1 className="sr-only">EV charging stations in Pakistan</h1>
      {/* Open the connections to the map's servers while the page settles. */}
      <link rel="preconnect" href="https://tiles.openfreemap.org" crossOrigin="anonymous" />

      {/* ── The map ── */}
      <div
        className="absolute inset-0"
        // Reaching for the map is a clear enough request to skip the wait.
        onPointerEnter={bootMapNow}
        onPointerDown={bootMapNow}
        onFocusCapture={bootMapNow}
      >
        {isMapReady ? (
          <MapView
            stations={filteredStations}
            selectedStation={selectedStation}
            onStationSelect={handleSelect}
            onMapClick={() => setSelectedStation(null)}
            userLocation={userLocation}
            fitOnLoad={fitOnLoad}
            padLeft={sideOpen ? PANEL_WIDTH + PANEL_GUTTER : 0}
            highlightId={hoverId}
          />
        ) : (
          <div aria-hidden="true" className="absolute inset-0">
            <MapLoadingMark />
          </div>
        )}
      </div>

      {/* ── Desktop: the panel, and its folded button ── */}
      <StationDock
        variant="side"
        {...dockShared}
        search={search('side')}
        onCollapse={() => setDockOpen(false)}
        className={cn(
          'absolute bottom-4 left-4 top-4 z-20 hidden w-[var(--panel-w)] lg:flex',
          GLASS_FRAME,
          'lg:[transition:transform_.55s_cubic-bezier(.16,1,.3,1),opacity_.35s,visibility_.55s]',
          dockOpen ? 'lg:visible lg:translate-x-0 lg:opacity-100' : 'lg:invisible lg:-translate-x-[calc(100%+24px)] lg:opacity-0',
        )}
      />
      {!dockOpen ? (
        <button
          type="button"
          onClick={() => setDockOpen(true)}
          className="absolute left-4 top-4 z-20 hidden h-12 items-center gap-2.5 rounded-full bg-ink pl-4 pr-5 text-sm font-semibold text-white shadow-e4 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt focus-visible:ring-offset-2 lg:inline-flex"
        >
          <PanelLeftOpen aria-hidden="true" className="h-[18px] w-[18px] text-volt" />
          Show list
          <span className="rounded-full bg-volt px-2 py-0.5 font-mono text-xs text-ink">{filteredStations.length}</span>
        </button>
      ) : null}

      {/* ── Phone: the floating search ── */}
      <div ref={topRef} className="absolute inset-x-0 top-0 z-30 p-3 lg:hidden">
        {search('float')}
      </div>

      {/* ── Phone: the sheet ── */}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 top-[calc(var(--top-h)+4px)] z-20 lg:hidden',
          sheet.drag === null && '[transition:transform_.45s_cubic-bezier(.16,1,.3,1)]',
        )}
        style={{ transform: sheetTransform(sheet, SHEET_PEEK, selectedStation !== null) }}
      >
        <StationDock
          variant="sheet"
          {...dockShared}
          grabProps={sheet.grabProps}
          sheetOpen={sheet.open}
          className="h-full shadow-[0_-12px_40px_-12px_rgba(11,12,14,.45)]"
        />
      </div>

      {/* ── Legend and locate ── */}
      <div className="absolute right-3 top-[calc(var(--top-h))] z-10 flex items-start gap-2 lg:right-4 lg:top-4">
        <div
          aria-label="Legend"
          className="flex h-11 items-center gap-2.5 rounded-full border border-ink/10 bg-paper/95 pl-2 pr-3 font-mono text-[11px] font-semibold text-ink shadow-e1 sm:gap-3.5 sm:pl-2.5 sm:pr-3.5 sm:text-xs"
        >
          {PIN_LEGEND.map((entry) => (
            <span key={entry.key} className="inline-flex items-center gap-[7px]">
              <i aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full ${LEGEND_SWATCH[entry.key]}`}>
                <Zap className="h-[11px] w-[11px] fill-current" />
              </i>
              {entry.label}
            </span>
          ))}
          {/* Status colours: dots only on smaller screens (named on hover and for screen readers), labelled on wide ones. */}
          <span aria-hidden="true" className="h-4 w-px bg-ink/15" />
          {STATUS_LEGEND.map((entry) => (
            <span key={entry.key} title={entry.label} className="inline-flex items-center gap-1.5">
              <i aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${entry.colorClass}`} />
              <span className="sr-only xl:not-sr-only">{entry.label}</span>
            </span>
          ))}
        </div>
        <MapControls
          onFilterClick={() => undefined}
          activeFilterCount={activeFilterCount}
          resultCount={filteredStations.length}
          onLocateMe={handleLocateMe}
          isLocating={isLocating}
          showFilterButton={false}
        />
      </div>

      {/* ── Desktop: the nearest charger, or the offer to find it ── */}
      {!selectedStation ? (
        <div
          className={cn(
            'pointer-events-none absolute bottom-5 z-10 hidden transition-[left] duration-500 lg:block',
            sideOpen ? 'left-[calc(var(--panel-w)+32px)]' : 'left-5',
          )}
        >
          <PopIn key={nearest?.id ?? 'ask'} className="pointer-events-auto">
            {nearest ? (
              <NearestCard station={nearest} onShow={handleSelect} onNavigate={handleNavigate} />
            ) : (
              <button
                type="button"
                onClick={handleLocateMe}
                aria-busy={isLocating}
                className="inline-flex h-12 items-center gap-2.5 rounded-full bg-volt pl-4 pr-5 text-[15px] font-semibold text-ink shadow-[0_14px_30px_-12px_rgba(11,12,14,.55)] transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
              >
                <LocateFixed aria-hidden="true" className={cn('h-[18px] w-[18px]', isLocating && 'animate-spin motion-reduce:animate-none')} />
                {isLocating ? 'Finding you…' : 'Find the nearest charger'}
              </button>
            )}
          </PopIn>
        </div>
      ) : null}

      {/* ── The chosen station (desktop): over the visible part of the map ── */}
      {selectedStation ? (
        <div
          className={cn(
            'pointer-events-none absolute bottom-0 right-16 z-20 hidden justify-center p-5 lg:flex',
            sideOpen ? 'left-[calc(var(--panel-w)+16px)]' : 'left-0',
          )}
        >
          <PopIn key={selectedStation.id} className="pointer-events-auto w-full max-w-[420px]">
            <StationPreviewCard
              station={selectedStation}
              distanceKm={selectedWithDistance?.distanceKm}
              onClose={() => setSelectedStation(null)}
              onNavigate={handleNavigate}
            />
          </PopIn>
        </div>
      ) : null}

      {/* Phone: the chosen station docks above the tab bar, where a thumb already is. */}
      {selectedStation ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 px-3 pb-3 lg:hidden">
          <PopIn key={selectedStation.id}>
            <StationPreviewCard
              station={selectedStation}
              distanceKm={selectedWithDistance?.distanceKm}
              onClose={() => setSelectedStation(null)}
              onNavigate={handleNavigate}
            />
          </PopIn>
        </div>
      ) : null}
    </section>
  )
}

/** The closest chargeable station to the visitor, with its two next steps. */
function NearestCard({
  station,
  onShow,
  onNavigate,
}: {
  station: Station & { distanceKm?: number }
  onShow: (station: Station) => void
  onNavigate: (station: Station) => void
}) {
  const kw = station.connectors.length > 0 ? Math.round(getMaxPower(station)) : 0
  return (
    <div className="flex w-[360px] items-center gap-3.5 rounded-[22px] border border-ink/10 bg-white p-3 pl-4 shadow-e4">
      <span
        aria-hidden="true"
        className={cn(
          'grid h-12 w-12 shrink-0 place-content-center justify-items-center rounded-2xl leading-none',
          kw >= FAST_CHARGER_KW ? 'bg-ink text-volt' : 'bg-stone text-ink',
        )}
      >
        <span className="font-mono text-[15px] font-bold">{kw || '—'}</span>
        <span className="mt-0.5 font-mono text-[9.5px] font-semibold opacity-60">kW</span>
      </span>
      <button type="button" onClick={() => onShow(station)} className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink">
        <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-volt-ink">Nearest charger</span>
        <span className="mt-0.5 block truncate text-[15px] font-semibold text-ink">{station.name}</span>
        <span className="block truncate text-[13px] text-muted">
          {station.distanceKm !== undefined ? `${formatDistance(station.distanceKm)} away · ` : ''}
          {station.address.area || station.address.city}
        </span>
      </button>
      <button
        type="button"
        onClick={() => onNavigate(station)}
        aria-label={`Directions to ${station.name}`}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-ink text-volt transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2"
      >
        <Navigation2 aria-hidden="true" className="h-[18px] w-[18px]" />
      </button>
    </div>
  )
}
