// src/components/dashboard/BookingChange.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { Dialog } from '@/components/ui/Dialog'
import {
  AT_CHARGER_STATUSES,
  bookableDates,
  EXTEND_OPTIONS,
  formatClock,
  formatDateLabel,
  formatSpan,
  minutesBetween,
  slotHasStarted,
  toClock,
  toMinutes,
} from '@/lib/charger-host'
import { requestExtension, requestSlotChange, withdrawRequest } from '@/lib/db/host-actions'
import { useNow } from '@/hooks/useNow'
import { getAvailability, type BookableCharger, type StartOption } from '@/lib/db/host-actions'
import type { BookingView, StationRequestView } from '@/lib/db/host-queries'
import { cn } from '@/lib/utils'

const CHIP = 'rounded-xl border-[1.5px] px-3 py-2 text-sm font-semibold transition-colors'
const CHIP_ON = 'border-ink bg-ink text-white'
const CHIP_OFF = 'border-ink/12 text-ink hover:border-ink/40'

function summary(request: StationRequestView, booking: BookingView): string {
  if (request.kind === 'extend') {
    const extra = request.extraMinutes ?? 0
    return `More time, until ${formatClock(toClock(toMinutes(booking.endTime) + extra))} (+${formatSpan(extra)})`
  }
  return `Move to ${formatDateLabel(request.date)}, ${formatClock(request.startTime)}${request.chargerId && request.chargerId !== booking.chargerId ? ' on another charger' : ''}`
}

/**
 * Where a booking's change request stands, and — while the booking is still
 * ahead or running — the button to ask for one.
 */
export function BookingChange({ booking, openRequest }: { booking: BookingView; openRequest: StationRequestView | null }) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  // The request waiting on the station; what was decided before shows under "Your requests".
  const pending = openRequest
  const now = useNow()
  const active =
    now !== null &&
    (booking.status === 'pending' || booking.status === 'confirmed' || AT_CHARGER_STATUSES.includes(booking.status)) &&
    !slotHasStarted(booking.date, booking.endTime, new Date(now))

  const withdraw = async () => {
    if (!pending) return
    setBusy(true)
    setError(null)
    const result = await withdrawRequest(pending.id).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    if (!result.ok) setError(result.message ?? 'Could not withdraw the request.')
    else router.refresh()
  }

  return (
    <div className="mt-3">
      {pending ? (
        <div className="rounded-[14px] border border-[rgba(84,104,255,.3)] bg-[rgba(84,104,255,.06)] px-4 py-3">
          <p className="m-0 text-sm text-ink">
            <span className="font-semibold">Waiting for the station:</span> {summary(pending, booking)}
          </p>
          <button
            type="button"
            onClick={withdraw}
            disabled={busy}
            className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : null}
            Withdraw request
          </button>
        </div>
      ) : null}
      {error ? <p role="alert" className="mb-0 mt-2 text-sm text-red-700">{error}</p> : null}

      {active && !pending ? (
        <>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mt-3 inline-flex h-10 items-center rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            Request a change
          </button>
          <ChangeDialog booking={booking} open={open} onClose={() => setOpen(false)} />
        </>
      ) : null}
    </div>
  )
}

function ChangeDialog({ booking, open, onClose }: { booking: BookingView; open: boolean; onClose: () => void }) {
  const router = useRouter()
  const started = slotHasStarted(booking.date, booking.startTime)
  const venue = booking.stationId ? `station:${booking.stationId}` : `business:${booking.businessId}`
  const length = minutesBetween(booking.startTime, booking.endTime)
  const dates = React.useMemo(() => bookableDates(), [])

  const [kind, setKind] = React.useState<'reschedule' | 'extend'>(started ? 'extend' : 'reschedule')
  const [date, setDate] = React.useState(dates[0] ?? booking.date)
  const [chargers, setChargers] = React.useState<BookableCharger[] | null>(null)
  const [chargerId, setChargerId] = React.useState(booking.chargerId)
  const [starts, setStarts] = React.useState<StartOption[] | null>(null)
  const [start, setStart] = React.useState('')
  const [extra, setExtra] = React.useState<number>(30)
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  // Chargers at this listing, once the dialog opens.
  React.useEffect(() => {
    if (!open || chargers) return
    getAvailability(venue, dates[0] ?? booking.date)
      .then((result) => setChargers(result.ok ? result.chargers : []))
      .catch(() => setChargers([]))
  }, [open, chargers, venue, dates, booking.date])

  // Free start times for the same length, leaving this booking's own time out.
  React.useEffect(() => {
    if (!open || kind !== 'reschedule') return
    setStart('')
    setStarts(null)
    let cancelled = false
    getAvailability(venue, date, { chargerId, minutes: length, excludeBookingId: booking.id })
      .then((result) => {
        if (!cancelled) setStarts(result.ok ? result.starts : [])
      })
      .catch(() => {
        if (!cancelled) setStarts([])
      })
    return () => {
      cancelled = true
    }
  }, [open, kind, venue, date, chargerId, length, booking.id])

  const submit = async () => {
    setError(null)
    if (kind === 'reschedule' && !start) return setError('Choose a new start time.')
    setBusy(true)
    const result = await (kind === 'reschedule'
      ? requestSlotChange(booking.id, date, start, note, chargerId)
      : requestExtension(booking.id, extra, note)
    ).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    if (!result.ok) return setError(result.message ?? 'Could not send the request.')
    onClose()
    router.refresh()
  }

  const visibleStarts = (starts ?? []).filter((option) => !(date === booking.date && chargerId === booking.chargerId && option.start === booking.startTime))

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Request a change"
      description={`Now: ${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}. The host approves or declines; your booking stays as it is until they do.`}
    >
      <div role="radiogroup" aria-label="Change" className="mb-5 inline-grid grid-cols-2 rounded-xl bg-ink/[.05] p-1">
        {(
          [
            ['reschedule', 'Another time'],
            ['extend', 'More time'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={kind === value}
            disabled={value === 'reschedule' && started}
            onClick={() => setKind(value)}
            className={cn(
              'h-9 rounded-lg px-4 text-sm font-semibold transition-colors disabled:opacity-40',
              kind === value ? 'bg-white text-ink shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {kind === 'reschedule' ? (
        <div className="grid gap-4">
          {/* Bookings are same-day, so a move is to another time today: no day to pick. */}
          {dates.length > 1 ? (
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">Day</p>
            <div className="scrollbar-hide -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {dates.map((day) => (
                <button key={day} type="button" aria-pressed={day === date} onClick={() => setDate(day)} className={cn(CHIP, 'shrink-0', day === date ? CHIP_ON : CHIP_OFF)}>
                  {day === dates[0] ? 'Today' : formatDateLabel(day)}
                </button>
              ))}
            </div>
          </div>
          ) : null}
          {chargers && chargers.filter((item) => item.bookable).length > 1 ? (
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">Charger</p>
              <div className="grid gap-2">
                {chargers
                  .filter((item) => item.bookable)
                  .map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={item.id === chargerId}
                      onClick={() => setChargerId(item.id)}
                      className={cn(CHIP, 'text-left', item.id === chargerId ? CHIP_ON : CHIP_OFF)}
                    >
                      {item.label}
                    </button>
                  ))}
              </div>
            </div>
          ) : null}
          <div>
            <p className="mb-2 text-sm font-semibold text-ink">New start ({formatSpan(length)}, same as now)</p>
            {starts === null ? (
              <p className="m-0 flex items-center gap-2 text-sm text-muted">
                <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Finding free times…
              </p>
            ) : visibleStarts.length === 0 ? (
              <p className="m-0 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">No free {formatSpan(length)} window that day. Try another day or charger.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {visibleStarts.map((option) => (
                  <button
                    key={option.start}
                    type="button"
                    aria-pressed={option.start === start}
                    onClick={() => setStart(option.start)}
                    className={cn(CHIP, 'font-mono', option.start === start ? CHIP_ON : CHIP_OFF)}
                  >
                    {formatClock(option.start)} – {formatClock(option.end)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div>
          <p className="mb-2 text-sm font-semibold text-ink">How much more time?</p>
          <div className="flex flex-wrap gap-2">
            {EXTEND_OPTIONS.map((value) => (
              <button key={value} type="button" aria-pressed={extra === value} onClick={() => setExtra(value)} className={cn(CHIP, 'font-mono', extra === value ? CHIP_ON : CHIP_OFF)}>
                +{formatSpan(value)}
              </button>
            ))}
          </div>
          <p className="mb-0 mt-2 text-[13px] text-muted">
            Until {formatClock(toClock(toMinutes(booking.endTime) + extra))}, if the charger is free and the site is still open.
          </p>
        </div>
      )}

      <label htmlFor={`change-note-${booking.id}`} className="mb-1.5 mt-5 block text-sm font-semibold text-ink">
        Note to the host <span className="font-normal text-muted">(optional)</span>
      </label>
      <textarea
        id={`change-note-${booking.id}`}
        rows={2}
        maxLength={300}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="e.g. Running late from Lahore — traffic on the M-2."
        className="w-full resize-y rounded-xl border-[1.5px] border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-ink"
      />
      {error ? <p role="alert" className="mb-0 mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{error}</p> : null}
      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={submit}
          disabled={busy || (kind === 'reschedule' && !start)}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
        >
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
          Send request
        </button>
        <button type="button" onClick={onClose} className="h-11 rounded-full px-4 text-sm font-semibold text-muted hover:text-ink">
          Cancel
        </button>
      </div>
    </Dialog>
  )
}

