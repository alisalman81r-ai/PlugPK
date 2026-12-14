// src/components/business/host/WorkflowActions.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, FormError, Ico, IN, NOTE_TEXTAREA } from '@/components/admin/network-kit'
import { CHECK_IN_EARLY_MINUTES, checkInWindow } from '@/lib/booking-policy'
import { formatClock, toClock, toMinutes, type BookingStatus } from '@/lib/charger-host'
import { checkInBooking, hostCancelBooking, markRefundSent, startCharging } from '@/lib/db/host-actions'
import { useNow } from '@/hooks/useNow'
import type { BookingView } from '@/lib/db/host-queries'
import { formatPkr } from '@/lib/listing-application'
import { cn } from '@/lib/utils'

import { Reveal } from './biz-kit'

/** A server action behind a button: busy state, error text, refresh on success. */
function useAction() {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const run = async (action: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(true)
    setError(null)
    const result = await action().catch(() => ({ ok: false, message: 'Could not reach plugpk. Check your connection.' }))
    setBusy(false)
    if (!result.ok) setError(result.message ?? 'Could not update the booking.')
    else router.refresh()
    return result.ok
  }
  return { busy, error, run }
}

const STEPS: { key: BookingStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'confirmed', label: 'Confirmed' },
  { key: 'checked-in', label: 'Checked in' },
  { key: 'charging', label: 'Charging' },
  { key: 'completed', label: 'Completed' },
]

/** Where a booking is in Pending → Confirmed → Checked in → Charging → Completed. */
export function WorkflowSteps({ status }: { status: string }) {
  const at = STEPS.findIndex((step) => step.key === status)
  if (at < 0) return null
  return (
    <ol aria-label="Booking progress" className="m-0 mt-3.5 flex list-none flex-wrap items-center gap-x-1.5 gap-y-1 p-0">
      {STEPS.map((step, index) => (
        <li key={step.key} className="flex items-center gap-1.5">
          <span
            aria-current={index === at ? 'step' : undefined}
            className={cn(
              'inline-flex h-6 items-center gap-1 rounded-full px-2.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em]',
              index < at && 'bg-[rgba(53,208,127,.14)] text-[#12804a]',
              index === at && 'bg-ink text-volt',
              index > at && 'bg-ink/[.05] text-fog',
            )}
          >
            {index < at ? <Ico name="check" className="h-3 w-3" /> : null}
            {step.label}
          </span>
          {index < STEPS.length - 1 ? <span aria-hidden="true" className="h-px w-3 bg-ink/15" /> : null}
        </li>
      ))}
    </ol>
  )
}

/** "Driver arrived" — or, on a no-show, "Driver did come". */
export function CheckInButton({ booking, undo = false }: { booking: BookingView; undo?: boolean }) {
  const { busy, error, run } = useAction()
  const now = useNow()
  if (now === null) return null
  const phase = checkInWindow(booking, now)
  if (phase === 'over') return null
  if (phase === 'early') {
    return (
      <p className="m-0 text-[13px] text-muted">
        Check-in opens at {formatClock(toClock(Math.max(0, toMinutes(booking.startTime) - CHECK_IN_EARLY_MINUTES)))}: scan the driver&apos;s QR
        code or tap Driver arrived.
      </p>
    )
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => run(() => checkInBooking(booking.id))} disabled={busy} className={btnClass(undo ? 'line' : 'ink', 'sm')}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="okc" />}
        {undo ? 'Driver did come — check in' : 'Driver arrived'}
      </button>
      {!undo ? <span className="text-[13px] text-muted">or scan the QR code on the driver&apos;s phone</span> : null}
      {error ? <FormError>{error}</FormError> : null}
    </span>
  )
}

export function StartChargingButton({ bookingId }: { bookingId: string }) {
  const { busy, error, run } = useAction()
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => run(() => startCharging(bookingId))} disabled={busy} className={btnClass('ink', 'sm')}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="bolt" />}
        Start charging
      </button>
      {error ? <FormError>{error}</FormError> : null}
    </span>
  )
}

/** The host cancels a confirmed booking, with a reason the driver reads. The advance is owed back in full. */
export function HostCancelButton({ booking }: { booking: BookingView }) {
  const { busy, error, run } = useAction()
  const [open, setOpen] = React.useState(false)
  const [reason, setReason] = React.useState('')
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={btnClass('line', 'sm')}>
        <Ico name="x" />
        Cancel booking
      </button>
    )
  }
  return (
    <Reveal>
      <div className="mt-1 w-full rounded-2xl border border-[rgba(255,90,31,.25)] bg-[rgba(255,90,31,.05)] p-3.5">
        <label htmlFor={`host-cancel-${booking.id}`} className="block text-sm font-medium text-[#8f2f0a]">
          Reason the driver will see <span aria-hidden="true">*</span>
        </label>
        <textarea
          id={`host-cancel-${booking.id}`}
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="e.g. The charger is out of service today."
          className={NOTE_TEXTAREA}
        />
        <p className="mb-0 mt-1.5 text-[12px] text-[#8f2f0a]">The driver&apos;s {formatPkr(booking.fee)} advance is then owed back in full.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button type="button" onClick={() => run(() => hostCancelBooking(booking.id, reason))} disabled={busy || !reason.trim()} className={btnClass('danger', 'sm')}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            Cancel booking
          </button>
          <button type="button" onClick={() => setOpen(false)} disabled={busy} className={btnClass('line', 'sm')}>
            Keep it
          </button>
        </div>
        {error ? (
          <div className="mt-2">
            <FormError>{error}</FormError>
          </div>
        ) : null}
      </div>
    </Reveal>
  )
}

/** A refund owed to the driver: the amount, and marking it sent with its transaction ID. */
export function RefundBox({ booking }: { booking: BookingView }) {
  const { busy, error, run } = useAction()
  const [reference, setReference] = React.useState('')
  if (!booking.refundDue || booking.refundDue <= 0) return null
  if (booking.refundSentAt) {
    return (
      <p className="mb-0 mt-3.5 rounded-xl border border-[rgba(53,208,127,.3)] bg-[rgba(53,208,127,.07)] px-3.5 py-2.5 text-sm text-[#0f6b3c]">
        Refund of {formatPkr(booking.refundDue)} sent · ref <span className="font-mono">{booking.refundReference}</span>
      </p>
    )
  }
  return (
    <div className="mt-3.5 rounded-2xl border border-[rgba(255,176,32,.5)] bg-[rgba(255,176,32,.09)] p-3.5">
      <p className="m-0 text-sm text-ink">
        <b>Refund due: {formatPkr(booking.refundDue)}</b>
        <span className="text-muted"> — send it to the driver ({booking.payerName}), then record the transaction ID.</span>
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <input
          aria-label="Refund transaction ID"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          maxLength={60}
          placeholder="Transaction ID"
          className={cn(IN, 'h-10 max-w-[220px] font-mono text-sm')}
        />
        <button type="button" onClick={() => run(() => markRefundSent(booking.id, reference))} disabled={busy || reference.trim().length < 4} className={btnClass('ink', 'sm')}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          Mark refund sent
        </button>
      </div>
      {error ? (
        <div className="mt-2">
          <FormError>{error}</FormError>
        </div>
      ) : null}
    </div>
  )
}
