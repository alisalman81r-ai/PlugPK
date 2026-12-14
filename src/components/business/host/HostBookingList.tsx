// src/components/business/host/HostBookingList.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, CARD, EmptyCard, FormError, Ico, IN, NOTE_TEXTAREA, Pill, type IcoName, type PillTone } from '@/components/admin/network-kit'
import { noShowAt } from '@/lib/booking-policy'
import {
  AT_CHARGER_STATUSES,
  BALANCE_METHOD_LABEL,
  BOOKING_STATUS_LABEL,
  cancelledLabel,
  EXTEND_OPTIONS,
  formatClock,
  formatDateLabel,
  formatSpan,
  karachiNow,
  minutesBetween,
  PAYOUT_METHOD_LABEL,
  sessionBill,
  slotHasStarted,
  toMinutes,
  type BookingStatus,
  type PayoutMethod,
} from '@/lib/charger-host'
import {
  decideBooking,
  extendBooking,
  getRescheduleOptions,
  hostCancelBooking,
  rescheduleBooking,
  type StartOption,
} from '@/lib/db/host-actions'
import { useNow } from '@/hooks/useNow'
import type { HostBookingView } from '@/lib/db/host-queries'
import { formatPkr } from '@/lib/listing-application'
import { cn, formatRelativeTime } from '@/lib/utils'

import { LIFT, Reveal, useBizEntrance } from './biz-kit'
import { NoShowButton, RecordSessionButton } from './BookingActions'
import { CheckInButton, RefundBox, StartChargingButton, WorkflowSteps } from './WorkflowActions'

const STATUS_TONE: Record<BookingStatus, { tone: PillTone; icon: IcoName }> = {
  pending: { tone: 'warn', icon: 'clock' },
  confirmed: { tone: 'ok', icon: 'okc' },
  declined: { tone: 'bad', icon: 'x' },
  cancelled: { tone: 'unk', icon: 'undo' },
  'checked-in': { tone: 'ok', icon: 'okc' },
  charging: { tone: 'ok', icon: 'bolt' },
  active: { tone: 'ok', icon: 'okc' },
  completed: { tone: 'unk', icon: 'okc' },
  'no-show': { tone: 'bad', icon: 'alert' },
}

/** `stationName` is set on the admin page, where bookings from every station share one list. */
type ListedBooking = HostBookingView & { stationName?: string }

type Panel = 'decline' | 'move' | 'extend' | 'cancel' | null

/** Minutes from now until the booking starts (negative once it has). Pakistan time. */
function minutesUntil(booking: ListedBooking, at: number): number {
  const now = karachiNow(new Date(at))
  const dayDiff = Math.round((Date.parse(`${booking.date}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86400000)
  return dayDiff * 1440 + toMinutes(booking.startTime) - now.minutes
}

function BookingCard({ booking, manage }: { booking: ListedBooking; manage: boolean }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<string | null>(null)
  const [panel, setPanel] = React.useState<Panel>(null)
  const [note, setNote] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  // The clock is read after mount, so the server and the browser render the same first frame.
  const now = useNow()
  const today = karachiNow(now === null ? undefined : new Date(now)).date
  const [moveDate, setMoveDate] = React.useState(booking.date >= today ? booking.date : today)
  const [options, setOptions] = React.useState<StartOption[] | null>(null)
  const [optionsNote, setOptionsNote] = React.useState<string | null>(null)
  const [moveTo, setMoveTo] = React.useState<string | null>(null)

  const run = async (key: string, action: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(key)
    setError(null)
    try {
      const result = await action()
      if (!result.ok) {
        setError(result.message ?? 'Could not update the booking.')
        return
      }
      setPanel(null)
      setNote('')
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const findTimes = async (date: string) => {
    setMoveDate(date)
    setOptions(null)
    setMoveTo(null)
    setOptionsNote(null)
    const result = await getRescheduleOptions(booking.id, date).catch(() => ({ ok: false, message: 'Could not reach plugpk.', starts: [] }))
    if (!result.ok) setOptionsNote(result.message ?? 'Could not load times.')
    else if (result.message) setOptionsNote(result.message)
    setOptions(result.starts)
  }

  const status = booking.status as BookingStatus
  const tone = STATUS_TONE[status] ?? STATUS_TONE.cancelled
  const pending = status === 'pending'
  const until = now === null ? Number.POSITIVE_INFINITY : minutesUntil(booking, now)
  const canManage = manage && now !== null
  const atCharger = AT_CHARGER_STATUSES.includes(status)
  // Bookings made before the workflow existed have no policy: they are closed
  // by hand from Confirmed (record or no-show), as before.
  const legacy = !booking.policy
  const started = now !== null && slotHasStarted(booking.date, booking.startTime, new Date(now))
  const pastGrace = now !== null && (booking.policy ? noShowAt(booking.policy, booking.date, booking.startTime) <= now : started)
  const canMove = canManage && (status === 'pending' || status === 'confirmed') && until > 0
  const canExtend = canManage && (status === 'confirmed' || atCharger)
  const canCancel = canManage && (status === 'confirmed' || status === 'pending') && until > 0
  const cancelled = status === 'cancelled' || status === 'declined'
  const bill = status === 'completed' && booking.amountCharged !== null ? sessionBill({ amountCharged: booking.amountCharged, fee: booking.fee }) : null
  const clockAt = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(new Date(iso)) : ''

  const facts: [string, React.ReactNode, boolean?][] = [
    ['Driver', <>{booking.driver.name} <span className="text-muted">· {booking.driver.email}</span></>],
    ['Car', booking.vehicle ?? '—'],
    [
      'Charge',
      booking.fromPct !== null && booking.toPct !== null
        ? `${booking.fromPct}% → ${booking.toPct}%${booking.energyKwh ? ` · ~${booking.energyKwh} kWh` : ''}${booking.durationMinutes ? ` · ${formatSpan(booking.durationMinutes)}` : ''}`
        : booking.durationMinutes
          ? `Booked by time · ${formatSpan(booking.durationMinutes)}`
          : '—',
    ],
    ['Advance', `${formatPkr(booking.fee)} via ${PAYOUT_METHOD_LABEL[booking.payMethod as PayoutMethod] ?? booking.payMethod}`],
    ['Paid by', booking.payerName],
    ['Transaction ID', booking.reference, true],
    ...(booking.chargingStartedAt ? ([['Charging from', formatClock(clockAt(booking.chargingStartedAt))]] as [string, React.ReactNode][]) : []),
  ]

  const toggle = (next: Panel) => {
    setError(null)
    setPanel((current) => (current === next ? null : next))
    if (next === 'move' && panel !== 'move') void findTimes(moveDate)
  }

  return (
    <li
      data-biz-in=""
      className={cn(
        CARD,
        LIFT,
        'grid grid-cols-[168px_minmax(0,1fr)] overflow-hidden max-[760px]:grid-cols-1',
        pending && 'border-[rgba(255,176,32,.55)]',
        atCharger && 'border-[#35D07F]',
      )}
    >
      {/* The slot: the one thing a host scans for. */}
      <div
        className={cn(
          'flex flex-col justify-between gap-3 border-r border-ink/[.09] p-5 max-[760px]:flex-row max-[760px]:items-center max-[760px]:border-b max-[760px]:border-r-0',
          pending ? 'bg-[rgba(255,176,32,.1)]' : atCharger ? 'bg-[rgba(53,208,127,.1)]' : 'bg-paper',
        )}
      >
        <div>
          <b className="block whitespace-nowrap font-mono text-[24px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-ink">
            {formatClock(booking.startTime)}
          </b>
          <span className="mt-1.5 block font-mono text-xs font-medium text-muted">to {formatClock(booking.endTime)}</span>
        </div>
        <Pill tone={tone.tone} icon={tone.icon} className="self-start max-[760px]:self-center">
          {cancelled ? cancelledLabel(status, booking.cancelledBy, 'host') : (BOOKING_STATUS_LABEL[status] ?? booking.status)}
        </Pill>
      </div>

      <div className="min-w-0 p-5">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          {booking.stationName ? <b className="font-display text-lg font-normal leading-tight text-ink">{booking.stationName}</b> : null}
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-ink [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted">
            <Ico name="plug" />
            {booking.chargerLabel}
          </span>
        </div>

        {booking.rescheduledFrom ? (
          <p className="m-0 mt-2 text-[13px] text-muted">
            Moved from {formatDateLabel(booking.rescheduledFrom.slice(0, 10))}, {formatClock(booking.rescheduledFrom.slice(11, 16))}
          </p>
        ) : null}
        {booking.arrivedAt && now !== null ? (
          <p className="m-0 mt-1 text-[13px] text-muted">
            Checked in {formatRelativeTime(booking.arrivedAt)}
            {booking.checkInMethod === 'qr' ? ' · QR scanned' : booking.checkInMethod === 'manual' ? ' · by hand' : ''}
          </p>
        ) : null}

        <dl className="m-0 mt-3.5 grid grid-cols-2 gap-x-6 gap-y-3 max-[560px]:grid-cols-1">
          {facts.map(([label, value, mono]) => (
            <div key={label} className="min-w-0">
              <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-fog">{label}</dt>
              <dd className={cn('m-0 mt-1 break-words text-sm text-ink', mono && 'font-mono font-semibold')}>{value}</dd>
            </div>
          ))}
        </dl>

        <WorkflowSteps status={status === 'active' ? 'checked-in' : status} />

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/[.09] pt-4">
          <a
            href={`/api/booking-receipts/${booking.id}`}
            target="_blank"
            rel="noreferrer"
            className="group mr-auto inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-ink no-underline [&_svg]:h-4 [&_svg]:w-4"
          >
            View receipt
            <Ico name="ext" className="transition-[translate] duration-300 ease-spring group-hover:[translate:3px_-1px]" />
          </a>
          {pending ? (
            <>
              <button type="button" onClick={() => run('confirm', () => decideBooking(booking.id, 'confirmed'))} disabled={busy !== null} className={btnClass('ink', 'sm')}>
                {busy === 'confirm' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
                Confirm
              </button>
              <button type="button" onClick={() => toggle('decline')} disabled={busy !== null} aria-expanded={panel === 'decline'} className={cn(btnClass('line', 'sm'), panel === 'decline' && 'border-ink')}>
                <Ico name="x" />
                Decline
              </button>
            </>
          ) : null}

          {canExtend ? (
            <button type="button" onClick={() => toggle('extend')} disabled={busy !== null} aria-expanded={panel === 'extend'} className={cn(btnClass('line', 'sm'), panel === 'extend' && 'border-ink')}>
              <Ico name="plus" />
              Extend
            </button>
          ) : null}
          {canMove ? (
            <button type="button" onClick={() => toggle('move')} disabled={busy !== null} aria-expanded={panel === 'move'} className={cn(btnClass('line', 'sm'), panel === 'move' && 'border-ink')}>
              <Ico name="clock" />
              Reschedule
            </button>
          ) : null}
          {canCancel && !pending ? (
            <button type="button" onClick={() => toggle('cancel')} disabled={busy !== null} aria-expanded={panel === 'cancel'} className={cn(btnClass('line', 'sm'), panel === 'cancel' && 'border-ink')}>
              <Ico name="x" />
              Cancel
            </button>
          ) : null}
        </div>

        {panel === 'decline' || panel === 'cancel' ? (
          <Reveal>
            <div className="mt-3.5 rounded-2xl border border-[rgba(255,90,31,.25)] bg-[rgba(255,90,31,.05)] p-3.5">
              <label htmlFor={`reason-${booking.id}`} className="block text-sm font-medium text-[#8f2f0a]">
                Reason the driver will see <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={`reason-${booking.id}`}
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={panel === 'decline' ? 'e.g. The advance has not reached my account.' : 'e.g. The charger needs an urgent repair that day.'}
                className={NOTE_TEXTAREA}
              />
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    run(panel, () => (panel === 'decline' ? decideBooking(booking.id, 'declined', note) : hostCancelBooking(booking.id, note)))
                  }
                  disabled={busy !== null || !note.trim()}
                  className={btnClass('danger', 'sm')}
                >
                  {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
                  {panel === 'decline' ? 'Decline booking' : 'Cancel booking'}
                </button>
                <button type="button" onClick={() => setPanel(null)} disabled={busy !== null} className={btnClass('line', 'sm')}>
                  Keep it
                </button>
              </div>
            </div>
          </Reveal>
        ) : null}

        {panel === 'extend' ? (
          <Reveal>
            <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-2xl border border-ink/[.09] bg-paper p-3.5">
              <span className="mr-1 text-sm font-medium text-ink">Add</span>
              {EXTEND_OPTIONS.map((minutes) => (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => run(`extend-${minutes}`, () => extendBooking(booking.id, minutes))}
                  disabled={busy !== null}
                  className={btnClass('line', 'sm')}
                >
                  {busy === `extend-${minutes}` ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}+{minutes} min
                </button>
              ))}
              <span className="text-[13px] text-muted">Only if the charger is free and the station still open.</span>
            </div>
          </Reveal>
        ) : null}

        {panel === 'move' ? (
          <Reveal>
            <div className="mt-3.5 grid gap-3 rounded-2xl border border-ink/[.09] bg-paper p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <label htmlFor={`move-${booking.id}`} className="text-sm font-medium text-ink">
                  Move to
                </label>
                <input
                  id={`move-${booking.id}`}
                  type="date"
                  min={today}
                  value={moveDate}
                  onChange={(e) => void findTimes(e.target.value)}
                  className={cn(IN, 'h-10 w-auto px-3 font-mono')}
                />
                <span className="text-[13px] text-muted">Same charger, same length ({formatSpan(toMinutes(booking.endTime) - toMinutes(booking.startTime))}).</span>
              </div>
              {options === null ? (
                <p className="m-0 flex items-center gap-2 text-[13px] text-muted">
                  <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                  Finding free times…
                </p>
              ) : options.length === 0 ? (
                <p className="m-0 text-[13px] text-muted">{optionsNote ?? 'No free time on this charger that day.'}</p>
              ) : (
                <div role="radiogroup" aria-label="Free start times" className="flex flex-wrap gap-1.5">
                  {options.map((option) => (
                    <button
                      key={option.start}
                      type="button"
                      role="radio"
                      aria-checked={moveTo === option.start}
                      onClick={() => setMoveTo(option.start)}
                      className={cn(
                        'h-9 rounded-full border-[1.5px] px-3 font-mono text-[13px] font-semibold tabular-nums transition-colors',
                        moveTo === option.start ? 'border-ink bg-ink text-volt' : 'border-ink/[.12] bg-white text-ink hover:border-ink/40',
                      )}
                    >
                      {formatClock(option.start)}
                    </button>
                  ))}
                </div>
              )}
              <input
                aria-label="Note for the driver"
                value={note}
                maxLength={300}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Note for the driver (optional)"
                className={cn(IN, 'h-10')}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => moveTo && run('move', () => rescheduleBooking(booking.id, moveDate, moveTo, note))}
                  disabled={busy !== null || !moveTo}
                  className={btnClass('ink', 'sm')}
                >
                  {busy === 'move' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
                  {moveTo ? `Move to ${formatDateLabel(moveDate)}, ${formatClock(moveTo)}` : 'Choose a time'}
                </button>
                <button type="button" onClick={() => setPanel(null)} disabled={busy !== null} className={btnClass('line', 'sm')}>
                  Cancel
                </button>
              </div>
            </div>
          </Reveal>
        ) : null}

        {pending && booking.confirmBy && now !== null ? (
          <p className="mb-0 mt-3 text-[13px] text-[#8a5a00]">
            Confirm by {formatClock(clockAt(booking.confirmBy))}, or the request is cancelled automatically and the advance is owed back.
          </p>
        ) : null}

        {/* The workflow: arrival (QR or "Driver arrived"), charging, completion. */}
        {canManage && status === 'confirmed' ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-2xl border border-ink/[.09] bg-paper p-3.5">
            <CheckInButton booking={booking} />
            {legacy && started ? (
              <span className="flex w-full flex-wrap gap-2">
                <RecordSessionButton booking={booking} />
                <NoShowButton bookingId={booking.id} />
              </span>
            ) : !legacy && pastGrace ? (
              <span className="flex w-full flex-wrap items-center gap-2">
                <span className="text-[13px] text-muted">The grace period is over.</span>
                <NoShowButton bookingId={booking.id} />
              </span>
            ) : null}
          </div>
        ) : null}
        {canManage && (status === 'checked-in' || status === 'active') ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-2xl border border-ink/[.09] bg-paper p-3.5">
            <p className="m-0 mr-auto text-sm text-ink">
              <b>Driver is here.</b> <span className="text-muted">Start charging when the car is plugged in.</span>
            </p>
            <StartChargingButton bookingId={booking.id} />
          </div>
        ) : null}
        {canManage && status === 'charging' ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-2xl border border-[rgba(84,104,255,.3)] bg-[rgba(84,104,255,.06)] p-3.5">
            <p className="m-0 mr-auto text-sm text-ink">
              <b>Charging since {formatClock(clockAt(booking.chargingStartedAt))}.</b>{' '}
              <span className="text-muted">When the car leaves, record the units and final cost.</span>
            </p>
            <RecordSessionButton booking={booking} label="Complete session" />
          </div>
        ) : null}
        {canManage && status === 'no-show' ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-2xl border border-ink/[.09] bg-paper p-3.5">
            <p className="m-0 mr-auto text-sm text-muted">
              {legacy ? 'Marked as a no-show.' : 'No check-in by the end of the grace period, so this became a no-show and the charger was freed.'}
            </p>
            <CheckInButton booking={booking} undo />
          </div>
        ) : null}

        {bill ? (
          <div className="mt-3.5 rounded-2xl border border-[rgba(53,208,127,.3)] bg-[rgba(53,208,127,.07)] p-3.5">
            <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-2.5 min-[560px]:grid-cols-4">
              {[
                ['Session', `${formatClock(booking.sessionStart ?? booking.startTime)} – ${formatClock(booking.sessionEnd ?? booking.endTime)}`],
                ['Length', formatSpan(Math.max(0, minutesBetween(booking.sessionStart ?? booking.startTime, booking.sessionEnd ?? booking.endTime)))],
                ['Energy', `${booking.deliveredKwh ?? '—'} kWh`],
                ['Bill', formatPkr(bill.total)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-fog">{label}</dt>
                  <dd className="m-0 mt-1 font-mono text-sm font-semibold tabular-nums text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mb-0 mt-2.5 text-[13px] text-muted">
              {bill.refund > 0
                ? `Advance was ${formatPkr(bill.refund)} more than the bill — due back to the driver.`
                : bill.balance > 0
                  ? `Balance ${formatPkr(bill.balance)} paid by ${BALANCE_METHOD_LABEL[booking.balancePaidVia ?? 'cash'].toLowerCase()}.`
                  : 'Covered by the advance.'}
              {booking.invoiceNo ? <> Invoice <span className="font-mono">{booking.invoiceNo}</span>.</> : null}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`/invoice/${booking.id}`} target="_blank" rel="noreferrer" className={btnClass('ink', 'sm')}>
                <Ico name="ext" />
                Invoice
              </a>
              {canManage ? <RecordSessionButton booking={booking} label="Correct" /> : null}
            </div>
          </div>
        ) : null}

        {booking.hostNote && (status === 'declined' || status === 'cancelled') && booking.cancelledBy === 'system' ? (
          <p className="mb-0 mt-3 text-[13px] text-muted">{booking.hostNote}</p>
        ) : booking.hostNote && (status === 'declined' || status === 'cancelled') ? (
          <p className="mb-0 mt-3 text-[13px] text-muted">
            {booking.cancelledBy === 'driver' ? 'Cancelled by the driver.' : `You told the driver: ${booking.hostNote}`}
          </p>
        ) : status === 'cancelled' && booking.cancelledBy === 'driver' ? (
          <p className="mb-0 mt-3 text-[13px] text-muted">Cancelled by the driver.</p>
        ) : null}
        {canManage ? <RefundBox booking={booking} /> : null}

        {error ? (
          <div className="mt-3">
            <FormError>{error}</FormError>
          </div>
        ) : null}
      </div>
    </li>
  )
}

/**
 * Bookings grouped by day. Ones waiting on the host stand out, and a car
 * at the charger is outlined green. `manage` turns on the host's tools —
 * check in, start charging, complete, move, extend, cancel, refunds — for a
 * partner's listing in the portal and for the team's own stations in the
 * Super Admin.
 */
export function HostBookingList({
  bookings,
  manage = false,
  emptyTitle = 'No upcoming bookings yet',
  emptyText = 'They appear here as soon as a driver books a slot.',
  newestFirst = false,
}: {
  bookings: ListedBooking[]
  manage?: boolean
  emptyTitle?: string
  emptyText?: string
  newestFirst?: boolean
}) {
  const root = React.useRef<HTMLDivElement>(null)
  useBizEntrance(root)

  if (bookings.length === 0) return <EmptyCard icon="inbox" title={emptyTitle} text={emptyText} />
  const days = [...new Set(bookings.map((booking) => booking.date))]
  if (newestFirst) days.sort((a, b) => (a < b ? 1 : -1))
  return (
    <div ref={root} className="grid gap-2">
      {days.map((day) => {
        const list = bookings.filter((booking) => booking.date === day)
        const waiting = list.filter((booking) => booking.status === 'pending').length
        const live = list.filter((booking) => AT_CHARGER_STATUSES.includes(booking.status)).length
        return (
          <section key={day} aria-label={formatDateLabel(day)}>
            <h3
              data-biz-in=""
              className="m-0 mb-2.5 mt-4 flex items-center gap-2.5 px-1 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink first:mt-0"
            >
              {formatDateLabel(day)}
              <span className="font-sans text-[13px] font-medium normal-case tracking-normal text-muted">
                {list.length} booking{list.length === 1 ? '' : 's'}
                {live ? ` · ${live} at the charger` : ''}
                {waiting ? ` · ${waiting} to confirm` : ''}
              </span>
              <i aria-hidden="true" className="h-px flex-1 bg-ink/[.09]" />
            </h3>
            <ul className="m-0 grid list-none gap-3 p-0">
              {list.map((booking) => (
                <BookingCard key={booking.id} booking={booking} manage={manage} />
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
