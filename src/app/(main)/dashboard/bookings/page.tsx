// src/app/(main)/dashboard/bookings/page.tsx
import type { Metadata } from 'next'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { DashboardLayout } from '@/components/dashboard/DashboardLayout'
import { ICal, IPin } from '@/components/dashboard/acct-icons'
import { EmptyPanel, GROUP_LABEL, PANEL } from '@/components/dashboard/dash-ui'
import { BookingChange } from '@/components/dashboard/BookingChange'
import { MyBookingCancel } from '@/components/dashboard/MyBookingCancel'
import { Tag, type TagTone } from '@/components/v2/ui'
import { CheckInQr } from '@/components/dashboard/CheckInQr'
import { describePolicy } from '@/lib/booking-policy'
import { BOOKING_STATUS_LABEL, cancelledLabel, formatClock, formatDateLabel, formatSpan, karachiNow, slotHasStarted } from '@/lib/charger-host'
import { sweepBookings } from '@/lib/db/booking-sweep'
import { getMyBookings, getMyRequests, type StationRequestView } from '@/lib/db/host-queries'
import { getDashboardShell } from '@/lib/db/queries'
import { getCurrentProfile } from '@/lib/db/session-actions'
import { formatPkr } from '@/lib/listing-application'

/**
 * The slots this account has booked, and where each one stands: waiting for
 * the host, confirmed, declined with the host's reason, cancelled, or charged
 * (with its invoice). A booking still ahead can be changed — another time or
 * more time — by asking the host. Upcoming first, then the rest; the full
 * record of charged sessions is in Charging history.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'My Bookings' }

const REQUEST_STATE: Record<StationRequestView['status'], { label: string; tone: TagTone }> = {
  open: { label: 'Waiting for the station', tone: 'amber' },
  accepted: { label: 'Accepted', tone: 'green' },
  declined: { label: 'Declined', tone: 'red' },
  answered: { label: 'Answered', tone: 'plain' },
  withdrawn: { label: 'Withdrawn', tone: 'plain' },
}

const TONE: Record<string, TagTone> = {
  active: 'green',
  pending: 'amber',
  confirmed: 'green',
  'checked-in': 'green',
  charging: 'volt',
  declined: 'red',
  cancelled: 'plain',
  completed: 'green',
  'no-show': 'red',
}

export default async function Page() {
  // Bookings are off for now (lib/bookings-live.ts).
  if (!BOOKINGS_LIVE) redirect('/dashboard')
  const profile = await getCurrentProfile()
  if (!profile) redirect('/login?redirect=/dashboard/bookings')

  // Lapsed requests and no-shows are settled before the page is shown.
  await sweepBookings()
  const [shell, bookings, requests] = await Promise.all([getDashboardShell(profile), getMyBookings(profile.id), getMyRequests(profile.id)])
  const openRequest = (bookingId: string) => requests.find((request) => request.status === 'open' && request.booking?.id === bookingId) ?? null
  const today = karachiNow().date
  // Ahead or happening now: everything that still holds a charger.
  const upcoming = bookings
    .filter(
      (booking) =>
        booking.status === 'checked-in' ||
        booking.status === 'charging' ||
        booking.status === 'active' ||
        ((booking.status === 'pending' || booking.status === 'confirmed') && booking.date >= today && !slotHasStarted(booking.date, booking.endTime)),
    )
    .reverse()
  const clockAt = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('en-PK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(new Date(iso)) : ''
  const earlier = bookings.filter((booking) => !upcoming.includes(booking))

  const card = (booking: (typeof bookings)[number], active: boolean) => (
    <li key={booking.id} className={PANEL}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={booking.listingHref} className="font-display text-[26px] leading-[1.1] text-ink decoration-volt decoration-2 underline-offset-4 hover:underline">
            {booking.listingName}
          </Link>
          <p className="mt-1 flex items-center gap-[5px] text-[13px] text-muted">
            <IPin size={14} /> {booking.listingCity}
          </p>
        </div>
        <Tag tone={TONE[booking.status] ?? 'plain'} mono>
          {booking.status === 'cancelled' || booking.status === 'declined'
            ? cancelledLabel(booking.status, booking.cancelledBy, 'driver')
            : BOOKING_STATUS_LABEL[booking.status]}
        </Tag>
      </div>
      <p className="mt-4 font-mono text-[15px] font-semibold tabular-nums text-ink">
        {formatDateLabel(booking.date)} · {formatClock(booking.startTime)} – {formatClock(booking.endTime)}
      </p>
      <p className="mt-1 text-sm text-muted">{booking.chargerLabel}</p>
      {booking.fromPct !== null && booking.toPct !== null ? (
        <p className="text-sm text-muted">
          {booking.vehicle ? `${booking.vehicle} · ` : ''}
          {booking.fromPct}% → {booking.toPct}%{booking.energyKwh ? ` · ~${booking.energyKwh} kWh` : ''}
        </p>
      ) : booking.durationMinutes ? (
        <p className="text-sm text-muted">
          {booking.vehicle ? `${booking.vehicle} · ` : ''}Booked by time · {formatSpan(booking.durationMinutes)}
        </p>
      ) : null}
      <p className="mt-3 border-t border-ink/10 pt-3 text-[13px] text-muted">
        Advance {formatPkr(booking.fee)} · ref <span className="font-mono">{booking.reference}</span>
        {booking.pricePerKwh ? ` · ${formatPkr(booking.pricePerKwh)}/unit, advance deducted from the bill` : ''}
      </p>
      {(booking.status === 'declined' || booking.status === 'cancelled') && booking.hostNote ? (
        <p className="mt-3 rounded-[14px] border border-[#FFCDBC] bg-[#FFECE6] px-4 py-3 text-sm text-[#B42E05]">
          {booking.cancelledBy === 'system' ? booking.hostNote : <><span className="font-semibold">Host:</span> {booking.hostNote}</>}
        </p>
      ) : null}
      {booking.status === 'pending' && active ? (
        <p className="mt-3 text-sm text-muted">
          The slot is held while the host checks your advance
          {booking.confirmBy ? `. If they have not confirmed by ${clockAt(booking.confirmBy)}, it is cancelled and your advance refunded in full.` : '.'}
        </p>
      ) : null}
      {booking.status === 'confirmed' && active ? (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[14px] border border-ink/10 bg-paper px-4 py-3">
          <p className="m-0 mr-auto text-sm text-ink">
            <span className="font-semibold">On arrival,</span> <span className="text-muted">show your check-in QR to the host.</span>
          </p>
          <CheckInQr
            bookingId={booking.id}
            listingName={booking.listingName}
            when={`${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}`}
          />
        </div>
      ) : null}
      {booking.rescheduledFrom ? (
        <p className="mt-3 rounded-[14px] border border-ink/10 bg-paper px-4 py-3 text-sm text-ink">
          <span className="font-semibold">Moved</span> from {formatDateLabel(booking.rescheduledFrom.slice(0, 10))}, {formatClock(booking.rescheduledFrom.slice(11, 16))}.
        </p>
      ) : null}
      {booking.status === 'checked-in' || booking.status === 'active' ? (
        <p className="mt-3 rounded-[14px] border border-[#BDEBD0] bg-[#EAF8F0] px-4 py-3 text-sm text-[#0f6b3c]">
          Checked in at {clockAt(booking.arrivedAt)}. The host starts your charge.
        </p>
      ) : null}
      {booking.status === 'charging' ? (
        <p className="mt-3 rounded-[14px] border border-ink/10 bg-ink px-4 py-3 text-sm text-white">
          <span className="text-volt">Charging</span> since {clockAt(booking.chargingStartedAt)}. Your bill is the units the charger delivers
          {booking.pricePerKwh ? ` at ${formatPkr(booking.pricePerKwh)} each` : ''}, less your advance.
        </p>
      ) : null}
      {(booking.refundDue ?? 0) > 0 ? (
        <p
          className={
            booking.refundSentAt
              ? 'mt-3 rounded-[14px] border border-[#BDEBD0] bg-[#EAF8F0] px-4 py-3 text-sm text-[#0f6b3c]'
              : 'mt-3 rounded-[14px] border border-[#FFE2A8] bg-[#FFF6E0] px-4 py-3 text-sm text-[#7a5200]'
          }
        >
          {booking.refundSentAt ? (
            <>
              Refund of {formatPkr(booking.refundDue ?? 0)} sent · ref <span className="font-mono">{booking.refundReference}</span>
            </>
          ) : (
            <>Refund due: {formatPkr(booking.refundDue ?? 0)}. The host sends it to the account you paid from and marks it here.</>
          )}
        </p>
      ) : null}
      {booking.policy && active && (booking.status === 'pending' || booking.status === 'confirmed') ? (
        <details className="mt-3 text-sm text-muted">
          <summary className="cursor-pointer font-semibold text-ink">Cancellation and no-show rules</summary>
          <ul className="mb-0 mt-2 grid gap-1 pl-5">
            {describePolicy(booking.policy).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      ) : null}
      {booking.status === 'completed' ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[14px] border border-[#BDEBD0] bg-[#EAF8F0] px-4 py-3 text-sm text-[#0f6b3c]">
          <span>
            Charged {booking.deliveredKwh} kWh{booking.amountCharged !== null ? ` · ${formatPkr(booking.amountCharged)}` : ''}
          </span>
          <a href={`/invoice/${booking.id}`} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-4">
            Invoice {booking.invoiceNo}
          </a>
        </div>
      ) : null}
      {booking.status === 'no-show' ? (
        <p className="mt-3 text-sm text-muted">
          {booking.policy ? 'No check-in by the end of the grace period, so this booking became a no-show.' : 'The host marked this booking as a no-show.'}
        </p>
      ) : null}
      {['pending', 'confirmed', 'checked-in', 'charging', 'active'].includes(booking.status) ? (
        <BookingChange booking={booking} openRequest={openRequest(booking.id)} />
      ) : null}
      {active && (booking.status === 'pending' || booking.status === 'confirmed') ? (
        <div className="mt-4">
          <MyBookingCancel
            bookingId={booking.id}
            status={booking.status}
            fee={booking.fee}
            policy={booking.policy}
            date={booking.date}
            startTime={booking.startTime}
          />
        </div>
      ) : null}
    </li>
  )

  return (
    <DashboardLayout
      title="My bookings."
      subtitle={upcoming.length > 0 ? `${upcoming.length} upcoming` : 'Charging slots you have booked'}
      user={shell.user}
      stats={shell.stats}
    >
      {bookings.length === 0 ? (
        <EmptyPanel
          icon={<ICal />}
          title="No bookings yet."
          body="Partner chargers that take bookings show a “Book a slot” section on their page."
          href="/map"
          cta="Find a charger"
        />
      ) : (
        <div className="flex flex-col gap-[18px]">
          {upcoming.length > 0 ? (
            <section>
              <h2 className={`${GROUP_LABEL} mb-3 mt-2.5`}>Upcoming</h2>
              <ul className="m-0 grid list-none gap-[18px] p-0 min-[1101px]:grid-cols-2">{upcoming.map((booking) => card(booking, true))}</ul>
            </section>
          ) : null}
          {requests.length > 0 ? (
            <section>
              <h2 className={`${GROUP_LABEL} mb-3 mt-2.5`}>Your requests</h2>
              <ul className="m-0 grid list-none gap-3 p-0 min-[1101px]:grid-cols-2">
                {requests.map((request) => (
                  <li key={request.id} className={PANEL}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <p className="m-0 min-w-0 text-[15px] text-ink">
                        {request.kind === 'extend'
                          ? `${request.extraMinutes ?? ''} more minutes on `
                          : request.kind === 'slot-change'
                            ? 'Change to '
                            : 'Is a charger free on '}
                        <span className="font-semibold">
                          {formatDateLabel(request.date)}, {formatClock(request.startTime)}
                        </span>{' '}
                        at <span className="font-semibold">{request.listingName}</span>
                      </p>
                      <Tag tone={REQUEST_STATE[request.status].tone} mono>
                        {REQUEST_STATE[request.status].label}
                      </Tag>
                    </div>
                    {request.note ? <p className="mt-2 text-sm text-muted">You wrote: “{request.note}”</p> : null}
                    {request.reply ? (
                      <p className="mt-2 rounded-[14px] border border-ink/10 bg-paper px-4 py-3 text-sm text-ink">
                        <span className="font-semibold">{request.answeredByName ?? 'The station'}:</span> {request.reply}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {earlier.length > 0 ? (
            <section>
              <h2 className={`${GROUP_LABEL} mb-3 mt-2.5`}>Earlier</h2>
              <ul className="m-0 grid list-none gap-[18px] p-0 min-[1101px]:grid-cols-2">{earlier.map((booking) => card(booking, false))}</ul>
            </section>
          ) : null}
        </div>
      )}
    </DashboardLayout>
  )
}
