// src/components/route/RouteStopCard.tsx
import { AlertTriangle, ArrowRight, Bed, Check, Coffee, MapPin, ParkingSquare, Utensils, Wifi, Zap, type IconType } from '@/components/ui/icons'
import Link from 'next/link'

import { VerifiedBadge } from '@/components/station/VerifiedBadge'
import { ExampleBadge } from '@/components/v2/ui'
import type { ChargeOutcome } from '@/hooks/useRoutePlanner'
import { formatDuration as formatChargeDuration } from '@/lib/charging-time'
import type { PlanStop } from '@/lib/route-plan'
import { SAMPLE_LISTING_LABEL, isSampleListing } from '@/lib/sample-listings'
import { showsVerifiedBadge } from '@/lib/station-verification'
import type { AmenityType, Station } from '@/lib/types'
import { cn, formatRating, getMaxPower } from '@/lib/utils'

export interface RouteStopCardProps {
  stop: PlanStop<Station>
  totalStops: number
  /** The stop's name: show it on the map. */
  onFocus?: () => void
  /** What each offered charge level leads to (from the planner hook). */
  outcomes?: ChargeOutcome[]
  /** The driver picked a charge level. */
  onChoose?: (level: number) => void
}

const AMENITY_ICON: Record<AmenityType, IconType> = {
  restaurant: Utensils,
  hotel: Bed,
  parking: ParkingSquare,
  washroom: Zap,
  wifi: Wifi,
  shopping: Zap,
  prayer: Zap,
  cafe: Coffee,
}

const AMENITY_LABEL: Record<AmenityType, string> = {
  restaurant: 'Food',
  hotel: 'Hotel',
  parking: 'Parking',
  washroom: 'Washroom',
  wifi: 'WiFi',
  shopping: 'Shops',
  prayer: 'Prayer',
  cafe: 'Café',
}

const MAX_AMENITIES = 4

/** A charge figure as a pill: ember when low, volt on departure. */
export function SocPill({ value, tone = 'plain' }: { value: number; tone?: 'plain' | 'to' }) {
  const low = value < 15
  return (
    <em
      className={cn(
        'inline-block rounded-full px-2 py-[2px] not-italic',
        low ? 'bg-[#FF5A1F]/15 text-[#FF8A5C]' : tone === 'to' ? 'bg-volt/15 text-volt' : 'bg-white/10 text-white',
      )}
    >
      {Math.round(value)}%
    </em>
  )
}

/**
 * One charging stop on the plan's timeline: the station, the charge it
 * arrives and leaves on, how long it takes, and the station's own details.
 */
export function RouteStopCard({ stop, totalStops, onFocus, outcomes, onChoose }: RouteStopCardProps) {
  const { station } = stop
  const maxPower = station.connectors.length > 0 ? getMaxPower(station) : 0
  const plugs = [...new Set(station.connectors.map((connector) => connector.type))]

  const available = station.amenities.filter((amenity) => amenity.available)
  const shown = available.slice(0, MAX_AMENITIES)
  const extra = available.length - shown.length

  return (
    <article aria-label={`Stop ${stop.order} of ${totalStops}: ${station.name}`} className="min-w-0 rounded-[18px] border border-volt/25 bg-volt/[0.06] p-3.5">
      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-volt">Stop {stop.order}</p>
      <div className="mt-1 flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[15px] font-semibold leading-[1.3] text-white">
          {onFocus ? (
            <button
              type="button"
              onClick={onFocus}
              className="rounded text-left underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
              title="Show on the map"
            >
              {station.name}
            </button>
          ) : (
            station.name
          )}
          {isSampleListing(station.id) ? <ExampleBadge className="ml-2 align-middle">{SAMPLE_LISTING_LABEL}</ExampleBadge> : null}
          {showsVerifiedBadge(station) ? <VerifiedBadge size="sm" onDark verifiedAt={station.verifiedAt} className="ml-2 align-middle" /> : null}
        </h3>
        <span className="shrink-0 whitespace-nowrap text-right font-mono leading-none">
          <b className="block text-[17px] font-semibold text-volt">{stop.chargeKw} kW</b>
          <small className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/40">{stop.mode}</small>
        </span>
      </div>

      <p className="mt-1 flex items-center gap-1.5 text-[13px] text-white/50">
        <MapPin size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">
          {station.address.area}, {station.address.city}
          {stop.distanceFromPreviousKm <= 0.5 ? ' · top up before you set off' : ''}
        </span>
      </p>

      <ChargeChoice stop={stop} outcomes={outcomes} onChoose={onChoose} />

      <p className="mt-2 font-mono text-[11px] text-white/40">
        {[plugs.join(' · '), maxPower > 0 && maxPower !== stop.chargeKw ? `charger up to ${maxPower} kW` : null].filter(Boolean).join(' · ')}
      </p>

      {/* Why this stop charges the way it does — AC on a car that cannot DC
          charge, or a socket we could not confirm fits. */}
      {stop.note ? (
        <p className="mt-2.5 rounded-xl border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-[12.5px] leading-[1.5] text-amber-200">{stop.note}</p>
      ) : null}

      {shown.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {shown.map((amenity) => {
            const Icon = AMENITY_ICON[amenity.type]
            return (
              <span key={amenity.type} className="flex items-center gap-1.5 text-white/55">
                <Icon size={14} className="shrink-0" aria-hidden="true" />
                <span className="text-xs">{AMENITY_LABEL[amenity.type]}</span>
              </span>
            )
          })}
          {extra > 0 ? <span className="text-xs text-white/45">+{extra} more</span> : null}
        </div>
      ) : null}

      <div className="mt-2.5 flex items-center justify-between gap-3 border-t border-white/[0.07] pt-2.5">
        <span className="text-xs text-white/45">
          {station.reviewCount > 0 ? `★ ${formatRating(station.rating)} · ${station.reviewCount} review${station.reviewCount === 1 ? '' : 's'}` : 'No reviews yet'}
        </span>
        <Link
          href={`/station/${station.slug}`}
          className="group/link inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-white underline-offset-4 hover:text-volt hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
        >
          View station
          <ArrowRight size={13} className="transition-transform duration-200 group-hover/link:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </article>
  )
}

/**
 * How much to charge at a stop: what the car arrives with, then three levels
 * to pick from, each with the time it takes, the driving it adds and where it
 * gets the car to next. The pick re-plans the rest of the trip. A level that
 * would reach the next charger (or the destination) below the safety margin
 * is shown in ember; the plan's own choice is marked Recommended.
 */
function ChargeChoice({
  stop,
  outcomes,
  onChoose,
}: {
  stop: PlanStop<Station>
  outcomes?: ChargeOutcome[]
  onChoose?: (level: number) => void
}) {
  const low = stop.lowArrival
  const list: ChargeOutcome[] =
    outcomes && outcomes.length > 0
      ? outcomes
      : stop.options.map((level) => ({
          level,
          minutes: level === stop.departureBatteryPercent ? stop.chargingTimeMinutes : null,
          addsKm: 0,
          nextName: '',
          nextIsDestination: false,
          nextArrival: null,
          safe: true,
          reaches: true,
          stops: 0,
          totalMinutes: 0,
          best: false,
        }))

  return (
    <div className="mt-2.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[12.5px] font-semibold text-white/70">
        <span className="inline-flex items-center gap-1.5">
          Arrive on <SocPill value={stop.arrivalBatteryPercent} />
        </span>
        <span className="font-sans text-[12px] font-normal text-white/45">· choose how much to charge</span>
      </p>
      {low ? (
        <p className="mt-1.5 flex gap-1.5 text-[12px] leading-[1.45] text-[#FF9B7A]">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          Very low on arrival. If this charger is busy or down, there is little left to reach another.
        </p>
      ) : null}

      <div role="radiogroup" aria-label={`Charge level at ${stop.station.name}`} className="mt-2 grid grid-cols-3 gap-1.5">
        {list.map((option) => {
          const chosen = option.level === stop.departureBatteryPercent
          const risky = !option.safe
          return (
            <button
              key={option.level}
              type="button"
              role="radio"
              aria-checked={chosen}
              disabled={!onChoose}
              onClick={() => onChoose?.(option.level)}
              className={cn(
                'relative flex min-w-0 flex-col items-start rounded-[14px] border px-2 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
                chosen
                  ? 'border-volt bg-volt/[0.12] shadow-[0_0_0_1px_rgba(212,255,58,.5)]'
                  : risky
                    ? 'border-[#FF5A1F]/30 bg-[#FF5A1F]/[0.06] hover:border-[#FF5A1F]/60'
                    : 'border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]',
                !onChoose && 'cursor-default',
              )}
            >
              {option.best ? (
                <span className="absolute -top-2 right-1 rounded-full bg-volt px-1.5 py-px font-mono text-[8.5px] font-bold uppercase tracking-[0.06em] text-ink">
                  Recommended
                </span>
              ) : null}
              <span className="flex w-full items-center justify-between gap-1">
                <span className={cn('font-mono text-[16px] font-bold leading-none tabular-nums', chosen ? 'text-volt' : 'text-white')}>
                  {option.level}%
                </span>
                {chosen ? <Check size={13} className="shrink-0 text-volt" aria-hidden="true" /> : null}
              </span>
              <span className="mt-1.5 font-mono text-[11px] text-white/70">
                {option.minutes !== null ? `~${formatChargeDuration(option.minutes)}` : '—'}
              </span>
              {option.addsKm > 0 ? <span className="font-mono text-[11px] text-white/45">+{option.addsKm} km</span> : null}
              {option.nextArrival !== null || !option.reaches ? (
                <span
                  className={cn(
                    'mt-1 text-[10.5px] leading-[1.3]',
                    !option.reaches ? 'text-[#FF8A5C]' : risky ? 'text-[#FF9B7A]' : 'text-white/55',
                  )}
                >
                  {!option.reaches
                    ? 'Not enough to finish'
                    : `${option.nextIsDestination ? 'Arrive' : 'Next stop'} on ${option.nextArrival}%`}
                </span>
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}
