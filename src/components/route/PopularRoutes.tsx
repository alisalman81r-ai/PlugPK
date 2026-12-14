// src/components/route/PopularRoutes.tsx
'use client'

import { ArrowRight, Clock } from '@/components/ui/icons'
import * as React from 'react'

import { GLASS_CARD, GLASS_LABEL } from '@/components/map/glass'
import { lookupPlace, positionInName } from '@/lib/places'
import { haversineKm } from '@/lib/route-corridor'
import { estimateDriveMinutes, getRoadDistanceKm, POPULAR_ROUTES, type PopularRoute } from '@/lib/route-distances'
import { ROAD_WINDING_FACTOR } from '@/lib/route-plan'
import { cn, formatDuration } from '@/lib/utils'

/**
 * The corridors people actually drive, under the form in the route planner's
 * panel. Most visitors are on one of these roads, and for them a plan should
 * be one tap: it fills the two cities in, and plans at once if a car is
 * already chosen.
 *
 * Each row states the distance and the drive time rather than a stop count:
 * the number of stops depends on the car, and a row that guessed at it would
 * be contradicted by the plan as often as not.
 */

export interface PopularRoutesProps {
  onSelect: (route: PopularRoute) => void
  /** The cities currently in the form, so the matching row reads as loaded. */
  origin?: string
  destination?: string
  className?: string
}

/** The places people drive to, most asked-for first: what the routes from a chosen start lead to. */
const DESTINATIONS = [
  'Islamabad',
  'Lahore',
  'Karachi',
  'Peshawar',
  'Faisalabad',
  'Multan',
  'Rawalpindi',
  'Murree',
  'Hyderabad',
  'Sialkot',
  'Abbottabad',
  'Gujranwala',
  'Sukkur',
  'Quetta',
  'Bahawalpur',
  'Sargodha',
]

/** What the corridors we know are, in a few words; others are described by length. */
const NOTES: Record<string, string> = {
  'islamabad→lahore': 'M-2 motorway',
  'karachi→lahore': 'The long haul',
  'islamabad→peshawar': 'M-1 motorway',
  'faisalabad→lahore': 'M-3 motorway',
  'hyderabad→karachi': 'M-9 motorway',
  'islamabad→murree': 'Weekend hill run',
}
const pair = (a: string, b: string) => [a.toLowerCase(), b.toLowerCase()].sort().join('→')

/** How many routes are offered from a chosen start. */
const MAX_ROUTES = 6
/** Places closer than this to the start (Islamabad and Rawalpindi) are not a route. */
const MIN_ROUTE_KM = 40

/** The start's label as a person reads it: a chosen spot without its coordinates. */
function shortName(name: string): string {
  return name.replace(/\s*\(-?\d+(?:\.\d+)?,\s*-?\d+(?:\.\d+)?\)\s*$/, '').trim()
}

/**
 * Routes from what is in the From field: to the places people drive to, most
 * asked-for first, with the road distance from the table where
 * it has one and an estimate (straight line × the usual winding) otherwise.
 * A current location or pinned spot is kept exactly, as the start. Null when
 * the field holds nothing we can place, so the general list shows instead.
 */
function routesFrom(origin: string): { label: string; routes: PopularRoute[] } | null {
  const value = origin.trim()
  if (!value) return null
  const at = lookupPlace(value)
  if (!at) return null
  // The city the start is in, by name if it is one (or ends with one), for the table and the notes.
  const named = DESTINATIONS.find((city) => city.toLowerCase() === value.toLowerCase())
  const label = named ?? shortName(value)
  const pinned = positionInName(value) !== null
  const routes = DESTINATIONS.flatMap((city) => {
    const to = lookupPlace(city)
    if (!to || city.toLowerCase() === value.toLowerCase()) return []
    const crow = haversineKm(at, to)
    if (crow < MIN_ROUTE_KM) return []
    const tabled = !pinned && named ? getRoadDistanceKm(named, city) : null
    const distanceKm = tabled ?? Math.round((crow * ROAD_WINDING_FACTOR) / 5) * 5
    const note =
      (named && NOTES[pair(named, city)]) || (distanceKm < 150 ? 'Short hop' : distanceKm < 450 ? 'Day trip' : 'Long drive, plan your stops')
    return [{ from: value, to: city, distanceKm, note }]
  }).slice(0, MAX_ROUTES)
  return routes.length > 0 ? { label, routes } : null
}

export function PopularRoutes({ onSelect, origin, destination, className }: PopularRoutesProps) {
  const norm = (s?: string) => (s ?? '').trim().toLowerCase()
  // Routes from the chosen start when there is one; the general list otherwise.
  const fromStart = React.useMemo(() => routesFrom(origin ?? ''), [origin])
  const routes = fromStart?.routes ?? POPULAR_ROUTES

  return (
    <section aria-labelledby="popular-routes-heading" className={className}>
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 id="popular-routes-heading" className={cn(GLASS_LABEL, 'min-w-0 truncate')}>
          {fromStart ? `Popular from ${fromStart.label}` : 'Popular routes'}
        </h3>
        <span className="shrink-0 font-mono text-[11px] text-white/35">{routes.length} corridors</span>
      </div>
      <ul role="list" className="grid gap-2">
        {routes.map((route) => {
          const active = norm(origin) === norm(route.from) && norm(destination) === norm(route.to)
          return (
            <li key={`${route.from}-${route.to}`}>
              <RouteRow route={route} onSelect={onSelect} active={active} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function RouteRow({ route, onSelect, active }: { route: PopularRoute; onSelect: (route: PopularRoute) => void; active: boolean }) {
  // Approximate, and said so: distance over an assumed average speed.
  const driveTime = formatDuration(estimateDriveMinutes(route.distanceKm))

  return (
    <button
      type="button"
      onClick={() => onSelect(route)}
      aria-label={`Plan ${shortName(route.from)} to ${route.to}, about ${route.distanceKm} kilometres`}
      aria-pressed={active}
      className={cn(
        GLASS_CARD,
        'group grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-3.5 py-3 text-left',
        '[transition:background-color_.2s,border-color_.2s,box-shadow_.3s] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
        active
          ? 'border-volt/50 bg-volt/[0.09] shadow-[0_14px_34px_-16px_rgba(212,255,58,.45)]'
          : 'hover:border-white/[0.16] hover:bg-white/[0.07]',
      )}
    >
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2 text-[14.5px] font-semibold text-white">
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#35D07F]" />
          <span className="truncate">{shortName(route.from)}</span>
          <ArrowRight size={13} className="shrink-0 text-white/35" aria-hidden="true" />
          <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-ember" />
          <span className="truncate">{route.to}</span>
        </span>
        <span className="mt-1 flex items-center gap-2 text-[12.5px] text-white/45">
          <Clock size={12} className="shrink-0" aria-hidden="true" />
          <span className="font-mono">~{driveTime}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{route.note}</span>
        </span>
      </span>
      <span className="text-right font-mono leading-none">
        <b className="block text-[17px] font-semibold tabular-nums text-white">{route.distanceKm.toLocaleString('en-PK')}</b>
        <small className="text-[10px] font-semibold tracking-[0.14em] text-white/35">KM</small>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'grid h-8 w-8 place-items-center rounded-full [transition:background-color_.25s,color_.25s,transform_.4s_cubic-bezier(.34,1.56,.64,1)]',
          active ? '-rotate-45 bg-volt text-ink' : 'bg-white/[0.07] text-white group-hover:-rotate-45 group-hover:bg-volt group-hover:text-ink',
        )}
      >
        <ArrowRight size={15} />
      </span>
    </button>
  )
}
