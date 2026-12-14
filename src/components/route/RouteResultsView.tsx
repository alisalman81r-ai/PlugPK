// src/components/route/RouteResultsView.tsx
'use client'

import { AlertTriangle, Map as MapIcon, Navigation2, ShieldCheck, X, Zap } from '@/components/ui/icons'
import Link from 'next/link'
import * as React from 'react'

import { GLASS_LABEL } from '@/components/map/glass'
import type { PlannedTrip } from '@/hooks/useRoutePlanner'
import { gsap, prefersReduced } from '@/lib/gsap'
import { estimateDriveMinutes } from '@/lib/route-distances'
import { RANGE_DERATE, vehicleName, withArticle, type PlanLeg } from '@/lib/route-plan'
import { CONNECTOR_LABEL } from '@/components/map/filter-options'
import { FAST_CHARGER_KW } from '@/lib/charging'
import { cn, formatDuration, getMaxPower } from '@/lib/utils'
import { RouteStopCard, SocPill } from './RouteStopCard'
import { RouteSummaryBar } from './RouteSummaryBar'

export interface RouteResultsViewProps {
  trip: PlannedTrip
  /** Save / share / sign-in controls, placed at the foot of the plan. */
  actions?: React.ReactNode
  /** A stop's name was picked: show that stop on the map. */
  onFocusStop?: (order: number) => void
  /** A nearby charger's name was picked: show it on the map. */
  onFocusPlace?: (at: { lat: number; lng: number }) => void
  /** The driver picked how much to charge at a stop. */
  onChooseCharge?: (stationId: string, level: number) => void
  /** Plan the same trip leaving on more charge (from the low-start warning). */
  onReplanFrom?: (startPercent: number) => void
}

/**
 * The plan, in the route planner's panel: the numbers, then the stops in order
 * on a timeline with every leg between them. The map beside the panel draws
 * the same plan.
 *
 * Every percentage on this screen comes from the plan, legs included. A trip
 * the car cannot make is said so first, above the numbers, so nobody reads a
 * distance and a drive time and sets off.
 */
export function RouteResultsView({
  trip,
  actions,
  onFocusStop,
  onFocusPlace,
  onChooseCharge,
  onReplanFrom,
}: RouteResultsViewProps) {
  const { plan } = trip
  /*
    The low start: the first charger (or the destination, with no stop) is
    reached below the safety margin. Said in red, first, with the one fix.
    "Keep it" hides it for this plan; a new plan asks again.
  */
  const firstStop = plan.stops[0]
  const lowStart =
    firstStop && firstStop.lowArrival
      ? { where: firstStop.station.name, percent: firstStop.arrivalBatteryPercent, min: plan.stopMin }
      : !firstStop && plan.arrivalPercent !== null && plan.arrivalPercent < plan.arriveMin
        ? { where: trip.destination, percent: plan.arrivalPercent, min: plan.arriveMin }
        : null
  const [keptLow, setKeptLow] = React.useState(false)
  React.useEffect(() => setKeptLow(false), [trip.startPercent, trip.origin, trip.destination])
  const saferStart = Math.max(80, trip.startPercent + 20)
  const unreachable = plan.status === 'unreachable'
  const n = plan.stops.length
  const finalLeg: PlanLeg | undefined = plan.legs[n]

  /*
    page-routes.js animateIn(), each time a new journey is shown: the figures
    pop up, the timeline slides in from the left and the legs' charge bars
    draw from the right. Not when the driver changes a charge level, the
    safety mode or a stop on the same journey: the panel replaying its whole
    entrance on every tap would hide the very change they are looking for.
    Reduced motion: everything is in place at once.
  */
  const rootRef = React.useRef<HTMLDivElement>(null)
  const journey = `${trip.id}|${trip.vehicle.id}|${trip.startPercent}`
  React.useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || prefersReduced()) return
    const ctx = gsap.context(() => {
      const all = (selector: string) => [...root.querySelectorAll(selector)]
      const from = (targets: Element[], vars: gsap.TweenVars) => targets.length > 0 && gsap.from(targets, vars)
      from(all('[data-rt-sum]'), { y: 14, autoAlpha: 0, duration: 0.55, ease: 'back.out(1.6)', stagger: 0.05 })
      from(all('[data-rt-tl]'), { x: -14, autoAlpha: 0, duration: 0.55, ease: 'expo.out', stagger: 0.05, delay: 0.15 })
      from(all('[data-rt-bar]'), { scaleX: 0, transformOrigin: 'right center', duration: 0.9, ease: 'expo.out', stagger: 0.08, delay: 0.35 })
    }, root)
    return () => ctx.revert()
    // journey names the trip; changes within it are not re-announced.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [journey])

  return (
    <div ref={rootRef} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
      <p className="text-[13px] leading-[1.5] text-white/50">
        <b className="font-semibold text-white">{vehicleName(trip.vehicle)}</b> · planned on{' '}
        <span className="font-mono text-white/70">{plan.usableRangeKm} km</span> from full ({Math.round(RANGE_DERATE * 100)}% of{' '}
        {trip.vehicle.rangeKm} km rated) · leaving on <span className="font-mono text-white/70">{trip.startPercent}%</span>
        {trip.distanceSource === 'estimate' ? <> · distance estimated, as the road route could not be fetched</> : null}
      </p>

      {unreachable ? (
        <div role="alert" className="rounded-[18px] border border-[#FF5A1F]/40 bg-[#FF5A1F]/10 px-4 py-3.5 text-[13.5px] leading-[1.55] text-white/80">
          <strong className="mb-1 flex items-center gap-2 text-[14.5px] font-semibold text-[#FF8A5C]">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            Not possible on the chargers we list.
          </strong>
          <p>{plan.reason}</p>
          {n > 0 ? <p className="mt-1">The stops below get you as far as the listed chargers allow.</p> : null}
          {onReplanFrom && trip.startPercent < 80 ? (
            <button
              type="button"
              onClick={() => onReplanFrom(Math.min(100, saferStart))}
              className="mt-2.5 inline-flex h-9 items-center rounded-full bg-volt px-4 text-[13px] font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
            >
              Try leaving on {Math.min(100, saferStart)}%
            </button>
          ) : null}
          <p className="mt-2">
            Know of a charger on this road?{' '}
            <Link href="/partners" className="font-semibold text-white underline underline-offset-2 hover:text-volt">
              List it
            </Link>
            .
          </p>
        </div>
      ) : null}

      {plan.warnings.length > 0 ? (
        <ul className="grid gap-2 rounded-[18px] border border-amber-300/25 bg-amber-300/10 px-4 py-3.5 text-[13px] leading-[1.55] text-amber-100">
          {plan.warnings.map((warning) => (
            <li key={warning} className="flex gap-2">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />
              {warning}
            </li>
          ))}
        </ul>
      ) : null}

      {lowStart && !keptLow ? (
        <div role="alert" className="rounded-[18px] border border-[#FF5A1F]/50 bg-[#FF5A1F]/[0.12] px-4 py-3.5 text-[13.5px] leading-[1.55] text-white/85">
          <strong className="mb-1 flex items-center gap-2 text-[14.5px] font-semibold text-[#FF8A5C]">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            You would reach {lowStart.where} on {lowStart.percent}%. Are you sure?
          </strong>
          <p>
            Leaving on {trip.startPercent}% gets you there below the safe {lowStart.min}%. If that charger is busy or not working, there is
            very little left to reach another.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {onReplanFrom && trip.startPercent < 100 ? (
              <button
                type="button"
                onClick={() => onReplanFrom(Math.min(100, saferStart))}
                className="inline-flex h-9 items-center rounded-full bg-volt px-4 text-[13px] font-semibold text-ink transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              >
                Leave on {Math.min(100, saferStart)}% instead
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setKeptLow(true)}
              className="inline-flex h-9 items-center rounded-full border border-white/20 px-4 text-[13px] font-semibold text-white/80 transition-colors hover:border-white/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
            >
              Yes, keep {trip.startPercent}%
            </button>
          </div>
        </div>
      ) : null}

      <RouteSummaryBar trip={trip} />

      <div>
        <h3 className={cn(GLASS_LABEL, 'mb-2')}>Your charging plan</h3>
        <p className="mb-3 flex items-center gap-2 rounded-[14px] border border-volt/20 bg-volt/[0.06] px-3 py-2 text-[12.5px] leading-[1.45] text-white/70">
          <ShieldCheck size={15} className="shrink-0 text-volt" aria-hidden="true" />
          <span>
            Planned safe: never below <b className="font-semibold text-white">{plan.stopMin}%</b> at a charger, and you arrive with at least{' '}
            <b className="font-semibold text-white">{plan.arriveMin}%</b>.
          </span>
        </p>
        <ol role="list">
          <TlNode marker={<span className="h-3 w-3 rounded-full bg-[#35D07F]" />} markerClass="bg-[#35D07F]/15 ring-1 ring-[#35D07F]/40">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className="text-[15px] font-semibold text-white">{trip.origin}</span>
              <span className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-white/60">
                Leave on <SocPill value={trip.startPercent} />
              </span>
            </div>
            <p className="mt-0.5 text-[12.5px] text-white/40">Start</p>
          </TlNode>

          {plan.stops.map((stop, i) => {
            const leg = plan.legs[i]
            return (
              <React.Fragment key={`${stop.station.id}-${stop.order}`}>
                {leg && leg.km > 0.5 ? <TlLeg leg={leg} min={plan.stopMin} /> : null}
                <TlNode
                  marker={<Zap size={15} className="fill-current" aria-hidden="true" />}
                  markerClass="bg-volt text-ink shadow-[0_0_0_4px_rgba(212,255,58,.18),0_8px_20px_-8px_rgba(212,255,58,.8)]"
                >
                  <RouteStopCard
                    stop={stop}
                    totalStops={n}
                    onFocus={onFocusStop ? () => onFocusStop(stop.order) : undefined}
                    outcomes={trip.outcomes[stop.station.id]}
                    onChoose={onChooseCharge ? (level) => onChooseCharge(stop.station.id, level) : undefined}
                  />
                </TlNode>
              </React.Fragment>
            )
          })}

          {/* No stops on a trip that fits: say so, so an empty list reads as
              an answer rather than as a gap. */}
          {finalLeg ? <TlLeg leg={finalLeg} min={plan.arriveMin} /> : unreachable ? <TlLeg bad /> : null}

          {unreachable ? (
            <TlNode marker={<X size={15} aria-hidden="true" />} markerClass="bg-[#FF5A1F]/15 text-[#FF8A5C] ring-1 ring-[#FF5A1F]/40">
              <span className="text-[15px] font-semibold text-white">{trip.destination} is out of reach</span>
              <p className="mt-0.5 text-[12.5px] text-white/40">Not reached on the chargers listed today</p>
            </TlNode>
          ) : (
            <TlNode marker={<span className="h-3 w-3 rounded-full bg-ember" />} markerClass="bg-ember/15 ring-1 ring-ember/40">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-[15px] font-semibold text-white">{trip.destination}</span>
                {plan.arrivalPercent !== null ? (
                  <span className="whitespace-nowrap font-mono text-[12.5px] font-semibold text-white/60">
                    Arrive on <SocPill value={plan.arrivalPercent} tone="to" />
                  </span>
                ) : null}
              </div>
              <p className="mt-0.5 text-[12.5px] leading-[1.5] text-white/40">
                Destination
                {n === 0 && plan.arrivalPercent !== null
                  ? ` · no charging stop needed: leaving with ${trip.startPercent}%, ${withArticle(vehicleName(trip.vehicle))} covers the ${trip.totalDistanceKm.toLocaleString('en-PK')} km and arrives with about ${plan.arrivalPercent}%.`
                  : ''}
              </p>
            </TlNode>
          )}
        </ol>
      </div>

      {trip.nearby.length > 0 ? <NearbyList trip={trip} onFocusPlace={onFocusPlace} /> : null}

      <div className="flex flex-wrap gap-2">
        {actions}
        <Link
          href="/map"
          className="inline-flex h-10 items-center gap-2 rounded-full border border-white/15 px-4 text-[13.5px] font-semibold text-white transition-colors hover:border-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt [&_svg]:h-4 [&_svg]:w-4"
        >
          <MapIcon aria-hidden="true" />
          All chargers
        </Link>
      </div>

      {/* The assumptions, in one place, so the numbers above can be judged. */}
      <p className="text-[12px] leading-[1.6] text-white/40">
        An estimate, not a promise. Planned on {Math.round(RANGE_DERATE * 100)}% of the car&apos;s rated range ({plan.usableRangeKm} km from
        a full battery) for motorway speeds and air-conditioning, planned safe: never below {plan.stopMin}% at a charger and arriving with at least
        {plan.arriveMin}%. At each stop you can pick how much to charge; Recommended is the plan&apos;s own choice. Only listed chargers your car can plug into are used. The road on the map comes from OpenStreetMap; the
        distances, times and charge figures here are the planner&apos;s own estimates. plugpk has no live view of whether a charger is free or working, so call ahead before you rely on
        a stop.
      </p>
    </div>
  )
}

/**
 * The chargers nearest the journey that the plan does not stop at: the
 * answer when there is no charger on the way, a backup when there is, and a
 * map of options for a short trip that needs none.
 */
function NearbyList({ trip, onFocusPlace }: { trip: PlannedTrip; onFocusPlace?: (at: { lat: number; lng: number }) => void }) {
  const unreachable = trip.plan.status === 'unreachable'
  const title = unreachable
    ? 'Nearest chargers to your route'
    : trip.plan.stops.length === 0
      ? 'Chargers near your route'
      : 'Other chargers near your route'
  return (
    <section aria-label={title}>
      <h3 className={cn(GLASS_LABEL, 'mb-2')}>{title}</h3>
      <ul className="grid gap-1.5">
        {trip.nearby.map(({ station, offRouteKm, fromStartKm }) => {
          const kw = station.connectors.length > 0 ? Math.round(getMaxPower(station)) : 0
          const plugs = [...new Set(station.connectors.map((connector) => CONNECTOR_LABEL[connector.type] ?? connector.type))]
          return (
            <li
              key={station.id}
              className="grid grid-cols-[38px_minmax(0,1fr)_auto] items-center gap-3 rounded-[16px] border border-white/[0.07] bg-white/[0.035] p-2.5"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'grid h-[38px] w-[38px] place-content-center justify-items-center rounded-[11px] leading-none',
                  kw >= FAST_CHARGER_KW ? 'bg-volt text-ink' : 'border border-white/10 bg-white/[0.07] text-white',
                )}
              >
                <span className="font-mono text-[12.5px] font-bold">{kw || '—'}</span>
                <span className="mt-0.5 font-mono text-[8.5px] font-semibold opacity-60">kW</span>
              </span>
              <span className="min-w-0">
                {onFocusPlace ? (
                  <button
                    type="button"
                    onClick={() => onFocusPlace(station.coordinates)}
                    title="Show on the map"
                    className="block max-w-full truncate rounded text-left text-[14px] font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
                  >
                    {station.name}
                  </button>
                ) : (
                  <span className="block truncate text-[14px] font-semibold text-white">{station.name}</span>
                )}
                <span className="mt-0.5 block truncate font-mono text-[11.5px] text-white/45">
                  {offRouteKm < 1 ? 'on the route' : `${offRouteKm} km off route`} · {station.address.city}
                  {offRouteKm < 60 && fromStartKm > 0 ? ` · ~${fromStartKm} km in` : ''}
                  {plugs.length ? ` · ${plugs.join(' · ')}` : ''}
                </span>
              </span>
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Get directions to ${station.name}`}
                title="Directions"
                className="grid h-9 w-9 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white transition-colors hover:border-volt hover:bg-volt hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              >
                <Navigation2 aria-hidden="true" className="h-4 w-4" />
              </a>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** A place on the timeline: a round marker on the rail, then its body. */
function TlNode({ marker, markerClass, children }: { marker: React.ReactNode; markerClass: string; children: React.ReactNode }) {
  return (
    <li data-rt-tl="" className="grid grid-cols-[30px_minmax(0,1fr)] gap-x-3">
      <div className="relative grid justify-items-center pt-1.5">
        <span aria-hidden="true" className={cn('relative z-[1] grid h-[30px] w-[30px] place-items-center rounded-full', markerClass)}>
          {marker}
        </span>
      </div>
      <div className="min-w-0 py-1.5">{children}</div>
    </li>
  )
}

/** The drive between two places: distance, time, charge used, as a bar. */
function TlLeg({ leg, bad = false, min = 15 }: { leg?: PlanLeg; bad?: boolean; /** Below this the bar turns ember. */ min?: number }) {
  return (
    <li data-rt-tl="" aria-hidden={leg ? undefined : true} className="grid grid-cols-[30px_minmax(0,1fr)] gap-x-3">
      <div className="relative">
        <span className={cn('absolute bottom-0 left-1/2 top-0 border-l-2 border-dashed', bad ? 'border-[#FF5A1F]/50' : 'border-white/15')} />
      </div>
      <div className="min-w-0 pb-3 pt-2">
        {leg ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[12px] font-medium text-white/45">
              <span>
                Drive <b className="font-semibold text-white">{leg.km.toLocaleString('en-PK')} km</b>
              </span>
              <span>~{formatDuration(estimateDriveMinutes(leg.km))}</span>
              <span>
                {Math.round(leg.startPercent)}% → {Math.round(leg.endPercent)}%
              </span>
            </div>
            <div aria-hidden="true" className="relative mt-2 h-1.5 overflow-hidden rounded-lg bg-white/[0.08]">
              <i
                data-rt-bar=""
                className={cn(
                  'absolute bottom-0 top-0 rounded-lg',
                  leg.endPercent < min ? 'bg-[linear-gradient(90deg,#FF5A1F,#FFB020)]' : 'bg-[linear-gradient(90deg,#BDEB1F,#D4FF3A)]',
                )}
                style={{
                  left: `${Math.max(0, leg.endPercent)}%`,
                  width: `${Math.max(1, leg.startPercent - Math.max(0, leg.endPercent))}%`,
                }}
              />
            </div>
          </>
        ) : (
          <span className="font-mono text-[12px] text-[#FF8A5C]">No listed charger close enough to keep going</span>
        )}
      </div>
    </li>
  )
}
