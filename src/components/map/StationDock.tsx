// src/components/map/StationDock.tsx
'use client'

import { ChevronDown, ChevronLeft, LocateFixed, Navigation2, RotateCcw, SlidersHorizontal, Star, Zap } from '@/components/ui/icons'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import * as React from 'react'

import { ExampleBadge } from '@/components/v2/ui'
import { FAST_CHARGER_KW } from '@/lib/charging'
import { CONNECTOR_TYPES } from '@/lib/constants'
import { SAMPLE_LISTING_LABEL, isSampleListing } from '@/lib/sample-listings'
import { COMING_SOON_LABEL, isComingSoon } from '@/lib/station-status'
import type { AmenityType, ChargingSpeed, ConnectorType, Station, StationFilters } from '@/lib/types'
import { cn, formatDistance, getMaxPower } from '@/lib/utils'
import { AMENITY_OPTIONS, CONNECTOR_LABEL, PRICE_OPTIONS, SPEED_OPTIONS } from './filter-options'
import { GLASS_EDGE, GLASS_GLOW, GLASS_LABEL, GLASS_SCROLL, GLASS_SHELL, GLASS_SOLID } from './glass'
import { hoursLine, type HoursTone } from './hours'

/**
 * Everything about the stations in one place: the search, the filters, the
 * cities and the list. On a desktop it is a panel down the left of the map;
 * on a phone the same content is a sheet that rises from the bottom.
 *
 * ── How it reads ───────────────────────────────────────────────────────
 *
 *   1. An ink head: how many chargers, then the two questions a driver asks
 *      first — how fast, and which plug — as visible choices, not menus. Each
 *      choice carries the number it would show, so a dead end is visible
 *      before it is chosen.
 *   2. A rail of cities with their counts, and "Near me" at its head.
 *   3. The list, sortable by city, by power or by distance. Each row leads
 *      with its power, so the list can be scanned for speed, and has its own
 *      directions button, so the commonest job needs no second tap.
 *
 * Hovering a row lifts its pin on the map; picking a pin brings its row into
 * view here. Every filter applies at once, to the pins and the list together.
 */

type ListedStation = Station & { distanceKm?: number }
type SortKey = 'city' | 'power' | 'near'

export interface StationDockProps {
  variant: 'side' | 'sheet'
  stations: ListedStation[]
  totalCount: number
  selectedStation: Station | null
  onSelect: (station: Station) => void
  onHover: (id: string | null) => void
  onNavigate: (station: Station) => void
  filters: StationFilters
  onUpdateFilter: <K extends keyof StationFilters>(key: K, value: StationFilters[K]) => void
  activeFilterCount: number
  onResetFilters: () => void
  cityCounts: { city: string; count: number }[]
  plugCounts: Partial<Record<ConnectorType, number>>
  speedCounts: Partial<Record<ChargingSpeed | 'any', number>>
  nowCounts: { available: number; bookable: number; verified: number }
  priceCounts: Record<string, number>
  hasUserLocation: boolean
  onLocate: () => void
  isLocating: boolean
  /** The search field, in the side panel's head (a phone floats it over the map). */
  search?: React.ReactNode
  /** The side panel's fold button. */
  onCollapse?: () => void
  /** The sheet's grab zone: drag or tap to raise and lower it. */
  grabProps?: React.HTMLAttributes<HTMLDivElement>
  /** Whether the sheet is raised; a lowered sheet folds its filters away. */
  sheetOpen?: boolean
  className?: string
}

const TONE: Record<HoursTone, string> = {
  open: 'text-volt',
  soon: 'text-amber-300',
  closed: 'text-rose-300',
}

/** Cities shown in the side panel's rail before "+n more". */
const RAIL_PREVIEW = 7

/** The visitor's clock, once mounted; null on the server and first paint. */
function useNow(): Date | null {
  const [now, setNow] = React.useState<Date | null>(null)
  React.useEffect(() => {
    setNow(new Date())
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export function StationDock({
  variant,
  stations,
  totalCount,
  selectedStation,
  onSelect,
  onHover,
  onNavigate,
  filters,
  onUpdateFilter,
  activeFilterCount,
  onResetFilters,
  cityCounts,
  plugCounts,
  speedCounts,
  nowCounts,
  priceCounts,
  hasUserLocation,
  onLocate,
  isLocating,
  search,
  onCollapse,
  grabProps,
  sheetOpen = true,
  className,
}: StationDockProps) {
  const side = variant === 'side'
  const now = useNow()
  const listRef = React.useRef<HTMLDivElement>(null)
  const sortRef = React.useRef<HTMLDivElement>(null)
  const [sort, setSort] = React.useState<SortKey>('city')
  const [moreOpen, setMoreOpen] = React.useState(false)
  const [allCities, setAllCities] = React.useState(false)
  /** A phone keeps the filters folded until asked; the side panel always shows them. */
  const [filtersOpen, setFiltersOpen] = React.useState(false)
  const showFilters = side || (filtersOpen && sheetOpen)

  // A position arriving is the answer to "near me": sort by it.
  const wasLocated = React.useRef(hasUserLocation)
  React.useEffect(() => {
    if (hasUserLocation && !wasLocated.current) setSort('near')
    wasLocated.current = hasUserLocation
  }, [hasUserLocation])

  const chooseSort = (next: SortKey) => {
    if (next === 'near' && !hasUserLocation) onLocate()
    setSort(next)
  }

  const groups = React.useMemo(() => {
    if (sort === 'power') {
      const list = [...stations].sort(
        (a, b) => (b.connectors.length ? getMaxPower(b) : 0) - (a.connectors.length ? getMaxPower(a) : 0) || a.name.localeCompare(b.name),
      )
      return [{ city: null as string | null, stations: list }]
    }
    if (sort === 'near' && hasUserLocation) {
      // Upstream order is already by distance.
      return [{ city: null as string | null, stations }]
    }
    const byCity = new Map<string, ListedStation[]>()
    for (const station of stations) {
      const list = byCity.get(station.address.city)
      if (list) list.push(station)
      else byCity.set(station.address.city, [station])
    }
    return [...byCity.entries()]
      .map(([city, list]) => ({ city: city as string | null, stations: [...list].sort((a, b) => a.name.localeCompare(b.name)) }))
      .sort((a, b) => b.stations.length - a.stations.length || (a.city ?? '').localeCompare(b.city ?? ''))
  }, [stations, sort, hasUserLocation])

  // A station picked on the map is brought into view in the list.
  const selectedId = selectedStation?.id
  React.useEffect(() => {
    const box = listRef.current
    if (!selectedId || !box) return
    const row = box.querySelector<HTMLElement>(`[data-row="${CSS.escape(selectedId)}"]`)
    if (!row) return
    // The pinned sort bar (49px) and city heading (40px) sit over the top of the list.
    const STICKY = 89
    // The list is `relative`, so it is the row's offset parent.
    const top = row.offsetTop
    if (top - STICKY < box.scrollTop || top + row.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTo({ top: Math.max(0, top - STICKY - 8), behavior: 'smooth' })
    }
  }, [selectedId])

  // A new filter or sort is a new list: if it was scrolled into, start at its top.
  React.useEffect(() => {
    const box = listRef.current
    const bar = sortRef.current
    if (box && bar && box.scrollTop > bar.offsetTop) box.scrollTo({ top: bar.offsetTop })
  }, [stations.length, filters.city, sort])

  const toggleConnector = (type: ConnectorType) =>
    onUpdateFilter(
      'connectorTypes',
      filters.connectorTypes.includes(type)
        ? filters.connectorTypes.filter((entry) => entry !== type)
        : [...filters.connectorTypes, type],
    )
  const toggleAmenity = (type: AmenityType) =>
    onUpdateFilter(
      'amenities',
      filters.amenities.includes(type) ? filters.amenities.filter((entry) => entry !== type) : [...filters.amenities, type],
    )

  const allCount = speedCounts.any ?? 0
  const cityTotal = cityCounts.reduce((sum, entry) => sum + entry.count, 0)
  const moreCount = (filters.minRating > 0 ? 1 : 0) + filters.amenities.length
  const nowCount =
    (filters.availableNow ? 1 : 0) + (filters.bookableOnly ? 1 : 0) + (filters.verifiedOnly ? 1 : 0) + (filters.maxPricePerKwh !== null ? 1 : 0)
  const filterCount = filters.connectorTypes.length + (filters.chargingSpeed ? 1 : 0) + moreCount + nowCount
  // The chosen city stays in the rail even when it sits past the preview.
  const railCities = cityCounts.map((entry, index) => ({
    ...entry,
    folded: !allCities && index >= RAIL_PREVIEW && entry.city !== filters.city,
  }))
  const hiddenCities = railCities.filter((entry) => entry.folded).length

  return (
    <section
      aria-label="Charging stations"
      className={cn(
        'relative isolate flex min-h-0 flex-col overflow-hidden text-white',
        side ? ['rounded-[28px]', GLASS_SHELL] : ['rounded-t-[28px]', GLASS_SOLID],
        className,
      )}
    >
      {/* Light in the glass: a volt glow from the top corner and a fainter one
          low on the far side, like a screen lit from within. */}
      <div aria-hidden="true" className={GLASS_GLOW} />

      {/* ── 1. The head ─────────────────────────────────────────── */}
      <div className="relative shrink-0">
        <div {...grabProps} className={cn('relative px-5 pt-4', !side && 'cursor-grab touch-none select-none pt-2.5 active:cursor-grabbing', grabProps?.className)}>
          {!side ? <span aria-hidden="true" className="mx-auto mb-2.5 block h-1 w-10 rounded-full bg-white/20" /> : null}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-volt">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-volt shadow-[0_0_10px_rgba(212,255,58,.9)]" />
                Charge map
              </p>
              <h2 aria-live="polite" className="mt-1.5 font-display text-[26px] leading-[1.05]">
                {stations.length} {stations.length === 1 ? 'charger' : 'chargers'}
                <span className="text-white/40"> {filters.city ? `in ${filters.city}` : 'across Pakistan'}</span>
              </h2>
              {stations.length < totalCount ? (
                <p className="mt-1 font-mono text-[11px] text-white/40">of {totalCount} listed</p>
              ) : null}
            </div>
            {side && onCollapse ? (
              <button
                type="button"
                onClick={onCollapse}
                aria-label="Hide the station list"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/75 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              >
                <ChevronLeft aria-hidden="true" className="h-[18px] w-[18px]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation()
                  setFiltersOpen((open) => !open)
                }}
                onPointerDown={(event) => event.stopPropagation()}
                aria-expanded={showFilters}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
                  filterCount ? 'border-volt bg-volt text-ink' : 'border-white/10 bg-white/[0.06] text-white',
                )}
              >
                <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
                Filters
                {filterCount ? <span className="rounded-full bg-ink px-1.5 font-mono text-[11px] text-volt">{filterCount}</span> : null}
              </button>
            )}
          </div>
        </div>

        <div className={cn('relative px-5', side ? 'pb-4' : 'pb-3')}>
          {side && search ? <div className="mt-3.5">{search}</div> : null}
        </div>
      </div>

      {/*
        Everything under the head scrolls as one column: the filters and the
        cities first, then the list. Scrolling into the list hands it the whole
        height, and the sort bar stays pinned at the top while it does.
      */}
      <div
        ref={listRef}
        data-lenis-prevent=""
        className={cn('relative flex min-h-0 flex-1 flex-col', GLASS_SCROLL)}
      >
        {showFilters ? (
          <div className="grid gap-4 px-5 pb-5 pt-1">
            {/* Power: one ordered choice, so one segmented track. */}
            <div>
              <p className={LABEL}>Power</p>
              <div role="radiogroup" aria-label="Charging power" className="grid grid-cols-5 gap-0.5 rounded-2xl border border-white/[0.06] bg-black/25 p-1">
                {SPEED_OPTIONS.map((option) => {
                  const on = filters.chargingSpeed === option.value
                  const count = option.value === null ? allCount : speedCounts[option.value] ?? 0
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`${option.label}, ${option.range}, ${count} stations`}
                      title={option.range}
                      disabled={!on && count === 0}
                      onClick={() => onUpdateFilter('chargingSpeed', option.value)}
                      className={cn(
                        'grid justify-items-center gap-0.5 rounded-xl py-1.5 text-[13px] font-semibold [transition:background-color_.2s,color_.2s,box-shadow_.2s] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt disabled:opacity-30',
                        on
                          ? 'bg-volt text-ink shadow-[0_6px_18px_-6px_rgba(212,255,58,.6)]'
                          : 'text-white/70 hover:bg-white/[0.06] hover:text-white',
                      )}
                    >
                      {option.label}
                      <span className={cn('font-mono text-[10px] font-medium', on ? 'text-ink/60' : 'text-white/35')}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Plugs: independent toggles, so chips. */}
            <div>
              <p className={LABEL}>Plug</p>
              <div className="flex flex-wrap gap-1.5">
                {CONNECTOR_TYPES.map((type) => {
                  const on = filters.connectorTypes.includes(type)
                  const count = plugCounts[type] ?? 0
                  return (
                    <button
                      key={type}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && count === 0}
                      onClick={() => toggleConnector(type)}
                      className={cn(TOGGLE_CHIP, 'h-9 px-3 text-[13px]', on ? TOGGLE_ON : TOGGLE_OFF)}
                    >
                      {CONNECTOR_LABEL[type]}
                      <span className={cn('font-mono text-[11px] font-medium', on ? 'text-volt/70' : 'text-white/35')}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Right now: what the hosts have reported, and who takes bookings. */}
            <div>
              <p className={LABEL}>Right now</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['availableNow', 'Available now', nowCounts.available, 'A charger the host reported available recently'],
                    ['bookableOnly', 'Bookable online', nowCounts.bookable, 'Takes bookings on plugpk'],
                    ['verifiedOnly', 'Verified', nowCounts.verified, 'Checked by the plugpk team in the last 6 months'],
                  ] as const
                ).filter(([key]) => BOOKINGS_LIVE || key !== 'bookableOnly').map(([key, label, count, hint]) => {
                  const on = filters[key]
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={on}
                      title={hint}
                      disabled={!on && count === 0}
                      onClick={() => onUpdateFilter(key, !on)}
                      className={cn(TOGGLE_CHIP, 'h-9 px-3 text-[13px]', on ? TOGGLE_ON : TOGGLE_OFF)}
                    >
                      {key === 'availableNow' ? (
                        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,.9)]" />
                      ) : null}
                      {label}
                      <span className={cn('font-mono text-[11px] font-medium', on ? 'text-volt/70' : 'text-white/35')}>{count}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Price: one ordered choice, like power. Only published prices match. */}
            <div>
              <p className={LABEL}>Price per kWh (PKR)</p>
              <div role="radiogroup" aria-label="Price per kWh" className="grid grid-cols-5 gap-0.5 rounded-2xl border border-white/[0.06] bg-black/25 p-1">
                {PRICE_OPTIONS.map((option) => {
                  const on = filters.maxPricePerKwh === option.value
                  const count = priceCounts[option.value === null ? 'any' : String(option.value)] ?? 0
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={option.value === null ? `Any price, ${count} stations` : `Up to ${option.value} rupees per kWh, ${count} stations`}
                      disabled={!on && count === 0}
                      onClick={() => onUpdateFilter('maxPricePerKwh', option.value)}
                      className={cn(
                        'grid justify-items-center gap-0.5 rounded-xl py-1.5 text-[13px] font-semibold [transition:background-color_.2s,color_.2s,box-shadow_.2s] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt disabled:opacity-30',
                        on
                          ? 'bg-volt text-ink shadow-[0_6px_18px_-6px_rgba(212,255,58,.6)]'
                          : 'text-white/70 hover:bg-white/[0.06] hover:text-white',
                      )}
                    >
                      {option.label}
                      <span className={cn('font-mono text-[10px] font-medium', on ? 'text-ink/60' : 'text-white/35')}>{count}</span>
                    </button>
                  )
                })}
              </div>
              {filters.maxPricePerKwh !== null ? (
                <p className="mt-1.5 text-[12px] text-white/45">Only listings that publish a price are shown.</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={moreOpen}
                aria-controls="dock-more"
                onClick={() => setMoreOpen((open) => !open)}
                className="inline-flex h-8 items-center gap-1 rounded-full text-[13px] font-semibold text-white/65 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              >
                Rating &amp; amenities
                {moreCount ? <span className="rounded-full bg-volt px-1.5 font-mono text-[11px] text-ink">{moreCount}</span> : null}
                <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform duration-300', moreOpen && 'rotate-180')} />
              </button>
              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={onResetFilters}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 text-[13px] font-semibold text-volt hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
                >
                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                  Reset all
                </button>
              ) : null}
            </div>

            {moreOpen ? (
              <div id="dock-more" className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  aria-pressed={filters.minRating >= 4}
                  onClick={() => onUpdateFilter('minRating', filters.minRating >= 4 ? 0 : 4)}
                  className={cn(TOGGLE_CHIP, 'h-8 px-3 text-[12.5px]', filters.minRating >= 4 ? TOGGLE_ON : TOGGLE_OFF)}
                >
                  <Star aria-hidden="true" className="h-3.5 w-3.5 fill-[#F5A524] text-[#F5A524]" />
                  4+ rated
                </button>
                {AMENITY_OPTIONS.map((amenity) => {
                  const on = filters.amenities.includes(amenity.type)
                  return (
                    <button
                      key={amenity.type}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleAmenity(amenity.type)}
                      className={cn(TOGGLE_CHIP, 'h-8 px-3 text-[12.5px]', on ? TOGGLE_ON : TOGGLE_OFF)}
                    >
                      {amenity.label}
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* ── 2. The cities ─────────────────────────────────────── */}
        <div className="shrink-0 border-y border-white/[0.07] bg-black/15">
          <div
            role="radiogroup"
            aria-label="City"
            className={cn(
              'flex gap-1.5 px-4 py-3',
              side ? 'flex-wrap' : 'overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            )}
          >
            <button
              type="button"
              onClick={() => chooseSort('near')}
              aria-pressed={sort === 'near' && hasUserLocation}
              aria-busy={isLocating}
              className={cn(RAIL_CHIP, sort === 'near' && hasUserLocation ? RAIL_ON : RAIL_OFF)}
            >
              <LocateFixed aria-hidden="true" className={cn('h-3.5 w-3.5', isLocating && 'animate-spin motion-reduce:animate-none')} />
              {isLocating ? 'Locating…' : 'Near me'}
            </button>
            <RailCity on={filters.city === null} count={cityTotal} onClick={() => onUpdateFilter('city', null)}>
              All
            </RailCity>
            {railCities.map((entry) => (
              <RailCity
                key={entry.city}
                on={filters.city === entry.city}
                count={entry.count}
                onClick={() => onUpdateFilter('city', filters.city === entry.city ? null : entry.city)}
                className={entry.folded ? 'lg:hidden' : undefined}
              >
                {entry.city}
              </RailCity>
            ))}
            {side && hiddenCities > 0 ? (
              <button
                type="button"
                onClick={() => setAllCities(true)}
                className={cn(RAIL_CHIP, 'border-dashed border-white/20 bg-transparent text-white/55 hover:border-white/40 hover:text-white')}
              >
                +{hiddenCities} more
              </button>
            ) : null}
            {side && allCities && cityCounts.length > RAIL_PREVIEW ? (
              <button type="button" onClick={() => setAllCities(false)} className={cn(RAIL_CHIP, 'border-transparent bg-transparent text-white/55 hover:text-white')}>
                Fewer
              </button>
            ) : null}
          </div>
        </div>

        {/* ── 3. The list ───────────────────────────────────────── */}
        <div
          ref={sortRef}
          className="sticky top-0 z-[2] flex h-[49px] shrink-0 items-center justify-between gap-3 border-b border-white/[0.07] bg-[#141619]/[0.97] px-5"
        >
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">Sort</span>
          <div role="radiogroup" aria-label="Sort stations" className="inline-flex gap-0.5 rounded-full border border-white/[0.06] bg-black/30 p-0.5">
            {(
              [
                ['city', 'By city'],
                ['power', 'Fastest'],
                ['near', 'Nearest'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={sort === key}
                onClick={() => chooseSort(key)}
                className={cn(
                  'h-8 rounded-full px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
                  sort === key ? 'bg-white/[0.14] text-white' : 'text-white/50 hover:text-white',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 pb-3">
          {stations.length === 0 ? (
            <div className="grid justify-items-center gap-2 px-6 py-14 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-white/10 bg-white/[0.05] text-volt">
                <Zap aria-hidden="true" className="h-5 w-5" />
              </span>
              <p className="mt-2 font-display text-[22px] leading-[1.15]">No chargers match.</p>
              <p className="max-w-[18rem] text-sm leading-relaxed text-white/55">Try another power or plug, or clear the filters.</p>
              <button
                type="button"
                onClick={onResetFilters}
                className="mt-3 inline-flex h-10 items-center rounded-full bg-volt px-5 text-sm font-semibold text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                Clear filters
              </button>
            </div>
          ) : (
            groups.map((group) => (
              <section key={group.city ?? 'all'} aria-label={group.city ? `Stations in ${group.city}` : 'Stations'}>
                {group.city ? (
                  <h3 className="sticky top-[49px] z-[1] flex h-10 items-center gap-2 border-b border-white/[0.06] bg-[#141619]/[0.97] px-5 font-mono text-[11.5px] font-semibold uppercase tracking-[0.14em] text-white/85">
                    {group.city}
                    <span className="text-volt">{group.stations.length}</span>
                  </h3>
                ) : null}
                <ul className="grid gap-2 px-3 pt-2">
                  {group.stations.map((station) => (
                    <Row
                      key={station.id}
                      station={station}
                      selected={station.id === selectedId}
                      showCity={!group.city}
                      now={now}
                      onSelect={onSelect}
                      onHover={onHover}
                      onNavigate={onNavigate}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>

      {side ? (
        /* The glass edge: a bright top lip and a hairline all round. */
        <span aria-hidden="true" className={GLASS_EDGE} />
      ) : null}
    </section>
  )
}

const LABEL = cn('mb-2 block', GLASS_LABEL)

/** Multi-select chips (plugs, amenities): a volt outline and tint when on. */
const TOGGLE_CHIP =
  'inline-flex items-center gap-1.5 rounded-full border font-semibold [transition:background-color_.2s,border-color_.2s,color_.2s] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt disabled:opacity-30'
const TOGGLE_ON = 'border-volt/60 bg-volt/[0.14] text-volt'
const TOGGLE_OFF = 'border-white/10 bg-white/[0.04] text-white/85 hover:border-white/30 hover:text-white'

/** Single-choice chips (the city rail): solid volt when on. */
const RAIL_CHIP =
  'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-semibold [transition:background-color_.2s,border-color_.2s,color_.2s] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt'
const RAIL_ON = 'border-volt bg-volt text-ink shadow-[0_6px_18px_-8px_rgba(212,255,58,.7)]'
const RAIL_OFF = 'border-white/10 bg-white/[0.04] text-white/85 hover:border-white/30 hover:text-white'

function RailCity({
  on,
  count,
  onClick,
  className,
  children,
}: {
  on: boolean
  count: number
  onClick: () => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={onClick} className={cn(RAIL_CHIP, on ? RAIL_ON : RAIL_OFF, className)}>
      {children}
      <span className={cn('font-mono text-[11px] font-medium', on ? 'text-ink/60' : 'text-white/35')}>{count}</span>
    </button>
  )
}

function Row({
  station,
  selected,
  showCity,
  now,
  onSelect,
  onHover,
  onNavigate,
}: {
  station: ListedStation
  selected: boolean
  /** In a list not grouped by city, the row names its city. */
  showCity: boolean
  now: Date | null
  onSelect: (station: Station) => void
  onHover: (id: string | null) => void
  onNavigate: (station: Station) => void
}) {
  const kw = station.connectors.length > 0 ? Math.round(getMaxPower(station)) : 0
  const fast = kw >= FAST_CHARGER_KW
  const plugs = [...new Set(station.connectors.map((connector) => connector.type))]
  const soon = isComingSoon(station)
  /* A charger that is not open yet, or reported out of service, says that
     instead of its hours: neither is somewhere to charge today. */
  const status = soon
    ? { tone: 'text-sky-300', text: COMING_SOON_LABEL }
    : station.status === 'offline'
      ? { tone: 'text-rose-300', text: 'Out of service' }
      : null
  const hours = !status && now ? hoursLine(station.operatingHours, now) : null
  const line = status ?? (hours ? { tone: TONE[hours.tone], text: hours.text } : null)
  const place = [station.address.area, showCity ? station.address.city : null].filter(Boolean).join(', ') || station.address.city
  const liveNow = liveSummary(station)

  return (
    <li
      data-row={station.id}
      onMouseEnter={() => onHover(station.id)}
      onMouseLeave={() => onHover(null)}
      className={cn(
        'group/row relative grid grid-cols-[minmax(0,1fr)_auto] items-center rounded-[18px] border [transition:background-color_.2s,border-color_.2s,box-shadow_.3s]',
        selected
          ? 'border-volt/50 bg-volt/[0.09] shadow-[0_0_0_1px_rgba(212,255,58,.18),0_14px_34px_-16px_rgba(212,255,58,.45)]'
          : 'border-white/[0.06] bg-white/[0.035] hover:border-white/[0.14] hover:bg-white/[0.07]',
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(station)}
        onFocus={() => onHover(station.id)}
        onBlur={() => onHover(null)}
        aria-pressed={selected}
        aria-label={`${station.name}, ${station.address.city}${kw ? `, ${kw} kilowatts` : ''}. Show on the map`}
        className="grid min-w-0 grid-cols-[48px_minmax(0,1fr)] items-center gap-3.5 rounded-[18px] py-3 pl-3 pr-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-volt"
      >
        {/* The power tile: the figure a driver scans the list for. */}
        <span
          aria-hidden="true"
          className={cn(
            'grid h-12 w-12 place-content-center justify-items-center rounded-[14px] leading-none',
            soon
              ? 'border-[1.5px] border-dashed border-sky-400/50 bg-sky-400/10 text-sky-300'
              : fast
                ? 'bg-volt text-ink shadow-[0_8px_20px_-10px_rgba(212,255,58,.8)]'
                : kw > 0
                  ? 'border border-white/10 bg-white/[0.07] text-white'
                  : 'border border-white/[0.06] bg-white/[0.03] text-white/35',
          )}
        >
          {kw > 0 ? (
            <>
              <span className="font-mono text-[15px] font-bold tracking-[-0.02em]">{kw}</span>
              <span className="mt-0.5 font-mono text-[9.5px] font-semibold opacity-60">kW</span>
            </>
          ) : (
            <Zap className="h-4 w-4" />
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold leading-snug text-white">{station.name}</span>
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[13px] leading-snug text-white/55">
            {line ? <span className={cn('shrink-0 font-semibold', line.tone)}>{line.text}</span> : null}
            {line ? <span aria-hidden="true" className="text-white/25">·</span> : null}
            <span className="truncate">{place}</span>
          </span>
          <span className="mt-1 flex min-w-0 items-center gap-2">
            {station.distanceKm !== undefined ? (
              <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                {formatDistance(station.distanceKm)}
              </span>
            ) : null}
            {liveNow ? (
              <span className={cn('inline-flex shrink-0 items-center gap-1 text-[11.5px] font-semibold', liveNow.tone)}>
                <span aria-hidden="true" className={cn('h-1.5 w-1.5 rounded-full', liveNow.dot)} />
                {liveNow.text}
              </span>
            ) : null}
            {station.pricePerKwh ? (
              <span className="shrink-0 font-mono text-[11px] font-semibold text-white/75">PKR {station.pricePerKwh}/kWh</span>
            ) : null}
            {plugs.length ? (
              <span className="truncate font-mono text-[11px] text-white/40">{plugs.map((type) => CONNECTOR_LABEL[type] ?? type).join(' · ')}</span>
            ) : null}
            {isSampleListing(station.id) ? <ExampleBadge className="h-5 text-[10.5px]">{SAMPLE_LISTING_LABEL}</ExampleBadge> : null}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => onNavigate(station)}
        aria-label={`Get directions to ${station.name}`}
        title="Directions"
        className={cn(
          'mr-3 grid h-10 w-10 place-items-center rounded-full border [transition:background-color_.2s,color_.2s,border-color_.2s,transform_.2s] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
          selected
            ? 'border-volt bg-volt text-ink'
            : 'border-white/10 bg-white/[0.06] text-white hover:border-volt hover:bg-volt hover:text-ink',
        )}
      >
        <Navigation2 aria-hidden="true" className="h-4 w-4" />
      </button>
    </li>
  )
}

/**
 * The station's status now, in a word, from its chargers' current reports:
 * any charger available beats busy ones. Nothing when no charger has a current
 * report — and down chargers already say "Out of service" on the line above.
 */
function liveSummary(station: Station): { text: string; tone: string; dot: string } | null {
  const statuses = station.connectors.map((connector) => connector.live?.status ?? 'unknown')
  if (statuses.includes('available')) return { text: 'Available now', tone: 'text-emerald-300', dot: 'bg-emerald-400' }
  if (statuses.includes('occupied')) return { text: 'Occupied', tone: 'text-blue-300', dot: 'bg-blue-400' }
  if (statuses.includes('reserved')) return { text: 'Reserved', tone: 'text-violet-300', dot: 'bg-violet-400' }
  return null
}
