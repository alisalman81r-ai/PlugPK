// src/components/route/RouteSummaryBar.tsx
import { GLASS_CARD } from '@/components/map/glass'
import type { PlannedTrip } from '@/hooks/useRoutePlanner'
import { formatDuration as formatChargeDuration } from '@/lib/charging-time'
import { cn, formatDuration } from '@/lib/utils'

export interface RouteSummaryBarProps {
  trip: PlannedTrip
}

/**
 * The trip in numbers, every one from the plan: the total on a volt bar, then
 * four tiles under it.
 *
 * Charge time uses the calculator's formatter, which rounds to what a charge
 * estimate can support, so the total here and the per-stop figures read the
 * same way.
 */
export function RouteSummaryBar({ trip }: RouteSummaryBarProps) {
  const { plan } = trip
  const unreachable = plan.status === 'unreachable'
  const charging = trip.totalChargingTimeMinutes

  const tiles = [
    { value: `${trip.totalDistanceKm.toLocaleString('en-PK')} km`, label: 'Distance' },
    { value: `~${formatDuration(trip.estimatedDriveTimeMinutes)}`, label: 'Driving' },
    { value: String(plan.stops.length), label: plan.stops.length === 1 ? 'Stop' : 'Stops' },
    { value: charging > 0 ? `~${formatChargeDuration(charging)}` : 'None', label: 'Charging' },
  ]

  const total = unreachable ? 'Not possible' : `~${formatDuration(Math.round(trip.estimatedDriveTimeMinutes + charging))}`

  return (
    <div>
      <div
        data-rt-sum=""
        className={cn(
          'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[18px] px-[18px] py-3.5',
          unreachable ? 'border border-[#FF5A1F]/40 bg-[#FF5A1F]/10' : 'bg-volt text-ink shadow-[0_14px_34px_-14px_rgba(212,255,58,.7)]',
        )}
      >
        <span className={cn('font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em]', unreachable ? 'text-[#FF8A5C]' : 'text-ink/60')}>
          Total trip time
        </span>
        <span className="flex items-baseline gap-2.5">
          <b className={cn('font-mono text-[22px] font-semibold tabular-nums', unreachable ? 'text-[#FF8A5C]' : 'text-ink')}>{total}</b>
          <span className={cn('font-mono text-xs', unreachable ? 'text-white/55' : 'text-ink/65')}>
            {plan.arrivalPercent !== null ? `arrive on ~${plan.arrivalPercent}%` : 'not reached'}
          </span>
        </span>
      </div>

      <dl className="mt-2 grid grid-cols-4 gap-1.5">
        {tiles.map((tile) => (
          <div key={tile.label} data-rt-sum="" className={cn(GLASS_CARD, 'flex min-w-0 flex-col-reverse rounded-[14px] px-2 py-2.5')}>
            <dt className="mt-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.12em] text-white/40">{tile.label}</dt>
            <dd className="truncate font-mono text-[13px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-white">{tile.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
