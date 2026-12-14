// src/components/business/host/ChargerStatusBoard.tsx
'use client'

import {
  AlertTriangle,
  BatteryCharging,
  CalendarClock,
  CheckCircle2,
  CircleSlash,
  Loader2,
  Wrench,
  type IconType,
} from '@/components/ui/icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { LiveStatusPill } from '@/components/ui/LiveStatusPill'
import {
  LIVE_STATUSES,
  REPORT_FRESH_HOURS,
  STATUS_HINT,
  STATUS_LABEL,
  type LiveStatus,
  type LiveView,
} from '@/lib/charger-status'
import { setFreePorts } from '@/lib/db/availability-actions'
import { setChargerLiveStatus, setStationChargerLiveStatus } from '@/lib/db/host-actions'
import { useNow } from '@/hooks/useNow'
import { cn, formatRelativeTime } from '@/lib/utils'

export interface StatusBoardCharger {
  id: string
  label: string
  /** What the host last reported, and when. */
  reported: LiveStatus | null
  reportedAt: string | null
  /** What drivers see now (report, booking running, fault reports). */
  live: LiveView
  /** Ports on the charger, and the host's last "ports free" count while still recent (partner listings). */
  ports?: number
  free?: { count: number; at: string } | null
}

/**
 * "Ports free now": on an Available charger with more than one port, the
 * host can say how many are free — drivers then read "2 of 3 free". Saved
 * with setFreePorts; Ahmad's availability report, folded into this control.
 */
function FreePortsStepper({ businessId, charger }: { businessId: string; charger: StatusBoardCharger }) {
  const router = useRouter()
  const ports = Math.max(1, charger.ports ?? 1)
  const [free, setFree] = React.useState(charger.free?.count ?? ports)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  React.useEffect(() => setFree(charger.free?.count ?? ports), [charger.free?.count, ports])

  const report = async (next: number) => {
    const before = free
    setFree(next)
    setBusy(true)
    setError(null)
    try {
      const result = await setFreePorts(businessId, charger.id, next)
      if (!result.ok) {
        setFree(before)
        setError(result.message ?? 'Could not save the ports.')
        return
      }
      router.refresh()
    } catch {
      setFree(before)
      setError('Could not reach plugpk. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2.5">
      <span className="text-[13px] text-muted">Ports free now</span>
      <span className="inline-flex items-center rounded-full border border-ink/[.09] bg-white">
        <button type="button" aria-label="One fewer free" disabled={busy || free <= 0} onClick={() => report(free - 1)} className="h-9 w-9 text-lg text-ink disabled:opacity-30">
          −
        </button>
        <b className="min-w-[64px] text-center font-mono text-sm tabular-nums text-ink">
          {free} of {ports}
        </b>
        <button type="button" aria-label="One more free" disabled={busy || free >= ports} onClick={() => report(free + 1)} className="h-9 w-9 text-lg text-ink disabled:opacity-30">
          +
        </button>
      </span>
      {busy ? <Loader2 size={14} className="animate-spin text-muted" aria-hidden="true" /> : null}
      {error ? <span role="alert" className="text-[13px] text-[#b23b0d]">{error}</span> : null}
    </div>
  )
}

const STYLE: Record<LiveStatus, { icon: IconType; on: string }> = {
  available: { icon: CheckCircle2, on: 'border-[#35D07F] bg-[rgba(53,208,127,.12)] text-[#12804a]' },
  occupied: { icon: BatteryCharging, on: 'border-blue-400 bg-blue-50 text-blue-800' },
  reserved: { icon: CalendarClock, on: 'border-violet-400 bg-violet-50 text-violet-800' },
  offline: { icon: CircleSlash, on: 'border-slate-400 bg-slate-100 text-slate-800' },
  'out-of-service': { icon: Wrench, on: 'border-ember bg-[rgba(255,90,31,.12)] text-[#b23b0d]' },
}

const clock = (date: Date) => new Intl.DateTimeFormat('en-PK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(date)

/** "Shown until 6:40 pm" for a moment-in-time status, "Stays until you change it" for the others. */
function validity(status: LiveStatus, at: string | null, now: number | null): { text: string; expired: boolean } {
  const hours = REPORT_FRESH_HOURS[status]
  if (hours === null) return { text: 'Stays until you change it', expired: false }
  if (!at) return { text: '', expired: true }
  const until = new Date(new Date(at).getTime() + hours * 3_600_000)
  if (now === null) return { text: '', expired: false }
  return until.getTime() < now
    ? { text: `Expired — drivers now see “Not reported”`, expired: true }
    : { text: `Shown to drivers until ${clock(until)}`, expired: false }
}

/**
 * One row per charger, five buttons: what it is doing right now. The tap is
 * the whole interaction — the new status shows at once and is saved behind
 * it; if the save fails the row goes back and says why.
 *
 * Used in the partner portal (target business) and on the team's own station
 * page in the admin (target station).
 */
export function ChargerStatusBoard({
  target,
  chargers,
  faultsHref,
}: {
  target: { kind: 'business'; businessId: string } | { kind: 'station' }
  chargers: StatusBoardCharger[]
  /** Where open fault reports are handled, when there are any. */
  faultsHref?: string
}) {
  const router = useRouter()
  const now = useNow()
  const initial = React.useCallback(
    () => Object.fromEntries(chargers.map((c) => [c.id, { status: c.reported, at: c.reportedAt }])),
    [chargers],
  )
  const [local, setLocal] = React.useState<Record<string, { status: LiveStatus | null; at: string | null }>>(initial)
  const [saving, setSaving] = React.useState<string | null>(null)
  const [error, setError] = React.useState<{ id: string; text: string } | null>(null)

  React.useEffect(() => setLocal(initial()), [initial])

  const choose = async (chargerId: string, status: LiveStatus) => {
    const before = local[chargerId] ?? { status: null, at: null }
    setLocal((current) => ({ ...current, [chargerId]: { status, at: new Date().toISOString() } }))
    setSaving(chargerId)
    setError(null)
    try {
      const result =
        target.kind === 'business'
          ? await setChargerLiveStatus(target.businessId, chargerId, status)
          : await setStationChargerLiveStatus(chargerId, status)
      if (!result.ok) {
        setLocal((current) => ({ ...current, [chargerId]: before }))
        setError({ id: chargerId, text: result.message ?? 'Could not update the status.' })
        return
      }
      router.refresh()
    } catch {
      setLocal((current) => ({ ...current, [chargerId]: before }))
      setError({ id: chargerId, text: 'Could not reach plugpk. Check your connection.' })
    } finally {
      setSaving(null)
    }
  }

  if (chargers.length === 0) return <p className="m-0 text-sm text-muted">Add a charger first.</p>

  return (
    <div>
      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {chargers.map((charger) => {
          const current = local[charger.id] ?? { status: null, at: null }
          const valid = current.status ? validity(current.status, current.at, now) : null
          const pending = saving === charger.id
          // What drivers see can differ from the last tap: a booking running now
          // shows Reserved, and an expired report shows Not reported.
          const shown = pending ? null : charger.live.status
          return (
            <li
              key={charger.id}
              className="rounded-[18px] border border-ink/[.09] bg-paper p-4 transition-[translate,box-shadow] duration-500 ease-out hover:[translate:0_-2px] hover:shadow-[0_20px_40px_-28px_rgba(11,12,14,.4)]"
            >
              <div className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                <div className="min-w-0">
                  <p className="m-0 font-display text-base font-normal text-ink">{charger.label}</p>
                  <p className="m-0 mt-1 flex items-center gap-1.5 font-mono text-[11px] text-fog">
                    {pending ? <Loader2 size={12} className="animate-spin" aria-hidden="true" /> : null}
                    {pending
                      ? 'Saving…'
                      : current.status && current.at
                        ? `${STATUS_LABEL[current.status]}${now !== null ? ` · set ${formatRelativeTime(current.at)}` : ''}${valid?.text ? ` · ${valid.text}` : ''}`
                        : 'No status set yet — drivers see “Not reported”'}
                  </p>
                </div>
                {shown ? (
                  <span className="flex flex-col items-end gap-1">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-fog">Drivers see</span>
                    <LiveStatusPill status={shown} size="sm" />
                  </span>
                ) : null}
              </div>

              <div role="radiogroup" aria-label={`Status of ${charger.label}`} className="grid grid-cols-2 gap-2 min-[520px]:grid-cols-3 min-[900px]:grid-cols-5">
                {LIVE_STATUSES.map((status) => {
                  const Icon = STYLE[status].icon
                  const on = current.status === status && !valid?.expired
                  return (
                    <button
                      key={status}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={STATUS_HINT[status]}
                      disabled={pending}
                      onClick={() => choose(charger.id, status)}
                      className={cn(
                        'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] px-2 text-[13px] font-semibold transition-[background-color,border-color,color,scale] duration-200 active:scale-[.97]',
                        on ? STYLE[status].on : 'border-ink/[.09] bg-white text-muted hover:border-ink/30 hover:text-ink',
                      )}
                    >
                      <Icon size={15} className="shrink-0" aria-hidden="true" />
                      <span className="truncate">{STATUS_LABEL[status]}</span>
                    </button>
                  )
                })}
              </div>

              {target.kind === 'business' && (charger.ports ?? 1) > 1 && current.status === 'available' && !valid?.expired && !pending ? (
                <FreePortsStepper businessId={target.businessId} charger={charger} />
              ) : null}

              {charger.live.source === 'booking' && !pending ? (
                charger.live.status === 'occupied' ? (
                  <p className="mb-0 mt-2.5 text-[13px] text-blue-800">A booked driver is checked in or charging here, so drivers see it as Occupied.</p>
                ) : (
                  <p className="mb-0 mt-2.5 text-[13px] text-violet-800">A confirmed booking is running on this charger, so drivers see it as Reserved.</p>
                )
              ) : null}
              {charger.live.openFaults > 0 ? (
                <p className="mb-0 mt-2.5 flex flex-wrap items-center gap-1.5 text-[13px] text-amber-800">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {charger.live.openFaults === 1 ? 'A driver reported a problem' : `${charger.live.openFaults} drivers reported problems`}
                  {faultsHref ? (
                    <Link href={faultsHref} className="font-semibold text-amber-900 underline underline-offset-2">
                      Review
                    </Link>
                  ) : null}
                </p>
              ) : null}
              {error?.id === charger.id ? (
                <p role="alert" className="mb-0 mt-2 text-[13px] text-[#b23b0d]">
                  {error.text}
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>
      <p className="mb-0 mt-3.5 text-[13px] leading-relaxed text-muted">
        Available counts for {REPORT_FRESH_HOURS.available} hours, Occupied and Reserved for {REPORT_FRESH_HOURS.occupied}; after that
        drivers see “Not reported” until you tap again. Offline and Out of service stay until you change them, and stop new bookings on that
        charger. A confirmed booking running now shows as Reserved by itself.
      </p>
    </div>
  )
}
