// src/components/dashboard/MyBookingCancel.tsx
'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { driverCancelRefund, type BookingPolicyValues } from '@/lib/booking-policy'
import { cancelMyBooking } from '@/lib/db/host-actions'
import { formatPkr } from '@/lib/listing-application'

import { abtn, ADLG, ADLG_BTNS, ADLG_H2, ADLG_P, FERR } from './dash-ui'

/**
 * Gives the slot back. The confirmation states exactly what comes back under
 * the booking's own rules, worked out when it opens (the same arithmetic the
 * server applies) — in the account pages' dialog (.adlg) rather than
 * window.confirm, which some in-app browsers suppress.
 */
export function MyBookingCancel({
  bookingId,
  status,
  fee,
  policy,
  date,
  startTime,
}: {
  bookingId: string
  status: string
  fee: number
  policy: BookingPolicyValues | null
  date: string
  startTime: string
}) {
  const [refund, setRefund] = React.useState(() => driverCancelRefund({ status, fee, policy, date, startTime }))
  const router = useRouter()
  const dialog = React.useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const titleId = `cancel-${bookingId}`

  const cancel = async () => {
    setBusy(true)
    setError(null)
    const result = await cancelMyBooking(bookingId).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    dialog.current?.close()
    if (!result.ok) setError(result.message ?? 'Could not cancel.')
    else router.refresh()
  }

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRefund(driverCancelRefund({ status, fee, policy, date, startTime }))
          dialog.current?.showModal()
        }}
        className={abtn('line', 'sm', 'text-[#c2410c] hover:border-[#c2410c]')}
      >
        {busy ? 'Cancelling…' : 'Cancel booking'}
      </button>
      {error ? <p role="alert" className={`${FERR} mt-2`}>{error}</p> : null}

      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        data-lenis-prevent
        className={ADLG}
      >
        <h2 id={titleId} className={ADLG_H2}>
          Cancel this booking?
        </h2>
        <p className={ADLG_P}>
          {refund.refund >= fee
            ? `You get your whole ${formatPkr(fee)} advance back.`
            : refund.refund > 0
              ? `It is past the free-cancellation time, so you get ${formatPkr(refund.refund)} of your ${formatPkr(fee)} advance back.`
              : `It is past the free-cancellation time, so the host keeps your ${formatPkr(fee)} advance.`}{' '}
          {refund.refund > 0 ? 'The host sends the refund to you and marks it sent here.' : ''}
        </p>
        <div className={ADLG_BTNS}>
          <button type="button" onClick={() => dialog.current?.close()} disabled={busy} className={abtn('line', 'md', 'max-[640px]:w-full')}>
            Keep it
          </button>
          <button type="button" onClick={() => void cancel()} disabled={busy} className={abtn('danger', 'md', 'max-[640px]:w-full')}>
            {busy ? 'Cancelling…' : 'Cancel booking'}
          </button>
        </div>
      </dialog>
    </>
  )
}
