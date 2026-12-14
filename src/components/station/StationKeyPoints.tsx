// src/components/station/StationKeyPoints.tsx

import {
  AlertTriangle,
  BadgeCheck,
  Banknote,
  CalendarCheck,
  Clock,
  MapPin,
  PlugZap,
  ShieldCheck,
  Zap,
  type IconType,
} from '@/components/ui/icons'

import type { KeyPoint, KeyPointIcon, StationKeyPoints as KeyPoints } from '@/lib/station-key-points'
import { cn } from '@/lib/utils'

const ICON: Record<KeyPointIcon, IconType> = {
  power: Zap,
  plug: PlugZap,
  where: MapPin,
  hours: Clock,
  price: Banknote,
  backup: ShieldCheck,
  confirmed: BadgeCheck,
  checked: CalendarCheck,
}

/** The long ones (where on the site) take a full row; the rest sit two or three to a row. */
const WIDE: KeyPointIcon[] = ['where']

/**
 * A charger's listing at a glance: a caution first if there is one, then a
 * tile per fact. Built from stationKeyPoints, so nothing here names a source.
 */
export function StationKeyPoints({ keyPoints, ownerNote }: { keyPoints: KeyPoints; ownerNote?: string }) {
  const { points, caution } = keyPoints
  return (
    <div className="grid gap-4">
      {caution ? (
        <p role="alert" className="flex items-start gap-2.5 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-[14.5px] leading-[1.5] text-amber-900">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          {caution}
        </p>
      ) : null}

      <ul className="grid list-none grid-cols-1 gap-2.5 p-0 sm:grid-cols-2 lg:grid-cols-3">
        {/* Full-row tiles first, so the rest fill whole rows with no gaps. */}
        {[...points.filter((p) => WIDE.includes(p.icon)), ...points.filter((p) => !WIDE.includes(p.icon))].map((point) => (
          <Tile key={point.icon} point={point} />
        ))}
      </ul>

      {ownerNote ? (
        <div className="rounded-2xl border border-ink/[0.08] bg-chalk/60 px-4 py-3.5">
          <p className="mb-1 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-muted">From the host</p>
          <p className="whitespace-pre-line text-[15px] leading-[1.65] text-ink/80">{ownerNote}</p>
        </div>
      ) : null}

      <p className="text-[12.5px] leading-[1.5] text-muted">
        Details from public charger listings and driver reports. Nothing shows this charger&apos;s live status, so call ahead before you rely on
        it.
      </p>
    </div>
  )
}

function Tile({ point }: { point: KeyPoint }) {
  const Icon = ICON[point.icon]
  return (
    <li
      className={cn(
        'flex items-start gap-3 rounded-2xl border border-ink/[0.08] bg-white px-3.5 py-3 shadow-[0_1px_2px_rgba(11,12,14,.04)]',
        WIDE.includes(point.icon) && 'sm:col-span-2 lg:col-span-3',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'grid h-9 w-9 shrink-0 place-items-center rounded-xl',
          point.icon === 'power' ? 'bg-volt text-ink' : 'bg-ink/[0.05] text-ink/70',
        )}
      >
        <Icon size={17} />
      </span>
      <span className="min-w-0">
        <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{point.label}</span>
        <span className="mt-0.5 block text-[15px] font-medium leading-[1.4] text-ink">{point.value}</span>
      </span>
    </li>
  )
}
