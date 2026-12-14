// src/components/business/host/BookingActions.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, FormError, Ico, NOTE_TEXTAREA } from '@/components/admin/network-kit'
import { Dialog } from '@/components/ui/Dialog'
import {
  BALANCE_METHOD_LABEL,
  BALANCE_METHODS,
  formatClock,
  formatDateLabel,
  formatSpan,
  karachiNow,
  MAX_SESSION_KWH,
  minutesBetween,
  sessionBill,
  toClock,
  toMinutes,
  type BalanceMethod,
} from '@/lib/charger-host'
import { completeBookingSession, markBookingNoShow } from '@/lib/db/host-actions'
import type { BookingView } from '@/lib/db/host-queries'
import { formatPkr } from '@/lib/listing-application'
import { cn } from '@/lib/utils'

const INPUT =
  'h-11 w-full rounded-xl border-[1.5px] border-ink/15 bg-white px-3.5 font-mono text-[15px] text-ink outline-none transition-colors focus:border-ink'

/**
 * Record how the session went: times, the energy the charger shows, and how
 * the rest of the bill was paid. The bill is worked out as the host types, the
 * same way the server works it out.
 */
export function RecordSessionButton({ booking, label = 'Record session' }: { booking: BookingView; label?: string }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  // Charging began when the host tapped Start charging; that is the session's start.
  const [start, setStart] = React.useState(() => {
    if (booking.sessionStart) return booking.sessionStart
    if (!booking.chargingStartedAt) return booking.startTime
    const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(
      new Date(booking.chargingStartedAt),
    )
    return parts
  })
  // A booking still running is being recorded early: the session ends now, not at the planned end.
  const [end, setEnd] = React.useState(() => {
    if (booking.sessionEnd) return booking.sessionEnd
    const now = karachiNow()
    return booking.date === now.date && now.minutes < toMinutes(booking.endTime) ? toClock(now.minutes) : booking.endTime
  })
  const [kwh, setKwh] = React.useState(booking.deliveredKwh ? String(booking.deliveredKwh) : '')
  const [amount, setAmount] = React.useState(booking.amountCharged !== null && !booking.pricePerKwh ? String(booking.amountCharged) : '')
  const [paidVia, setPaidVia] = React.useState<BalanceMethod | ''>(
    booking.balancePaidVia && booking.balancePaidVia !== 'advance' ? booking.balancePaidVia : '',
  )
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const energy = Number(kwh)
  const charged = booking.pricePerKwh
    ? Number.isFinite(energy) && energy > 0
      ? Math.round(energy * booking.pricePerKwh)
      : null
    : amount.trim() !== '' && Number.isInteger(Number(amount))
      ? Number(amount)
      : null
  const bill = charged !== null ? sessionBill({ amountCharged: charged, fee: booking.fee }) : null

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    const result = await completeBookingSession(booking.id, {
      sessionStart: start,
      sessionEnd: end,
      deliveredKwh: energy,
      amountCharged: booking.pricePerKwh ? null : Number(amount),
      balancePaidVia: paidVia || null,
    }).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    if (!result.ok) return setError(result.message ?? 'Could not save the session.')
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={btnClass(booking.status === 'completed' ? 'line' : 'ink', 'sm')}>
        <Ico name={booking.status === 'completed' ? 'pen' : 'check'} />
        {label}
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={booking.status === 'completed' ? 'Correct the session' : 'Record the session'}
        description={`${formatDateLabel(booking.date)} · ${booking.chargerLabel}. The driver sees this in their charging history and on their invoice.`}
      >
        <form onSubmit={save}>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Charging started</span>
              <input type="time" required value={start} onChange={(e) => setStart(e.target.value)} className={INPUT} />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Charging ended</span>
              <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} className={INPUT} />
            </label>
          </div>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-sm font-semibold text-ink">Energy delivered</span>
            <span className="relative block">
              <input
                inputMode="decimal"
                required
                value={kwh}
                onChange={(e) => setKwh(e.target.value.replace(/[^\d.]/g, '').slice(0, 6))}
                placeholder="As the charger shows it"
                className={cn(INPUT, 'pr-14')}
                aria-describedby={`kwh-hint-${booking.id}`}
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">kWh</span>
            </span>
            <span id={`kwh-hint-${booking.id}`} className="mt-1 block text-[12px] text-muted">
              Read it off the charger&apos;s screen or receipt. Up to {MAX_SESSION_KWH} kWh.
            </span>
          </label>
          {booking.pricePerKwh ? null : (
            <label className="mt-3 block">
              <span className="mb-1.5 block text-sm font-semibold text-ink">Amount charged for the energy</span>
              <span className="relative block">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">PKR</span>
                <input
                  inputMode="numeric"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 7))}
                  className={cn(INPUT, 'pl-14')}
                />
              </span>
              <span className="mt-1 block text-[12px] text-muted">This booking was made without a price per unit, so enter the total.</span>
            </label>
          )}

          {bill ? (
            <dl className="m-0 mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-paper p-3.5 text-center">
              {[
                ['Bill', formatPkr(bill.total)],
                ['Advance paid', `− ${formatPkr(bill.advance)}`],
                bill.refund > 0 ? ['To refund', formatPkr(bill.refund)] : ['Balance due', formatPkr(bill.balance)],
              ].map(([term, value]) => (
                <div key={term}>
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-fog">{term}</dt>
                  <dd className="m-0 mt-1 font-mono text-[15px] font-semibold tabular-nums text-ink">{value}</dd>
                </div>
              ))}
              {booking.pricePerKwh ? (
                <p className="col-span-3 m-0 text-[12px] text-muted">
                  {energy} kWh × {formatPkr(booking.pricePerKwh)} per unit, the price this booking was made at.
                </p>
              ) : null}
            </dl>
          ) : null}

          {bill && bill.balance > 0 ? (
            <fieldset className="m-0 mt-4 border-0 p-0">
              <legend className="mb-2 text-sm font-semibold text-ink">How the driver paid the balance</legend>
              <div className="flex flex-wrap gap-2">
                {BALANCE_METHODS.map((method) => (
                  <label
                    key={method}
                    className={cn(
                      'flex h-10 cursor-pointer items-center gap-2 rounded-full border-[1.5px] px-3.5 text-sm transition-colors',
                      paidVia === method ? 'border-ink bg-ink text-white' : 'border-ink/15 text-ink hover:border-ink/40',
                    )}
                  >
                    <input type="radio" name={`paid-${booking.id}`} checked={paidVia === method} onChange={() => setPaidVia(method)} className="sr-only" />
                    {BALANCE_METHOD_LABEL[method]}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : bill && bill.refund > 0 ? (
            <p className="mb-0 mt-3 text-[13px] text-amber-800">
              The advance was more than the bill. Refund {formatPkr(bill.refund)} to the driver; the invoice shows it as due back.
            </p>
          ) : null}

          {start && end && minutesBetween(start, end) > 0 ? (
            <p className="mb-0 mt-3 text-[12px] text-muted">Session length: {formatSpan(minutesBetween(start, end))}</p>
          ) : null}
          {error ? (
            <div className="mt-3">
              <FormError>{error}</FormError>
            </div>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={btnClass('ink')}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
              {booking.status === 'completed' ? 'Save correction' : 'Save and create invoice'}
            </button>
            <button type="button" onClick={() => setOpen(false)} disabled={busy} className={btnClass('line')}>
              Cancel
            </button>
          </div>
        </form>
      </Dialog>
    </>
  )
}

/** The driver never came. Asks once before closing the booking. */
export function NoShowButton({ bookingId }: { bookingId: string }) {
  const router = useRouter()
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const mark = async () => {
    setBusy(true)
    setError(null)
    const result = await markBookingNoShow(bookingId).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    if (!result.ok) setError(result.message ?? 'Could not update the booking.')
    else router.refresh()
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {confirming ? (
        <>
          <span className="text-sm text-muted">The driver did not come?</span>
          <button type="button" onClick={mark} disabled={busy} className={btnClass('danger', 'sm')}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            Mark no-show
          </button>
          <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={btnClass('line', 'sm')}>
            Back
          </button>
        </>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className={btnClass('line', 'sm')}>
          No-show
        </button>
      )}
      {error ? <FormError>{error}</FormError> : null}
    </span>
  )
}
