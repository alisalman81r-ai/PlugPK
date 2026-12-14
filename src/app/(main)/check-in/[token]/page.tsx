// src/app/(main)/check-in/[token]/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { StartChargingButton } from '@/components/business/host/WorkflowActions'
import { WRAP_NARROW } from '@/components/v2/ui'
import { BOOKING_STATUS_LABEL, formatClock, formatDateLabel, type BookingStatus } from '@/lib/charger-host'
import { getAdminActor } from '@/lib/db/admin-access'
import { sweepBookings } from '@/lib/db/booking-sweep'
import { prisma } from '@/lib/db/client'
import { loadListingFor } from '@/lib/db/portal-access'
import { getSessionUserId } from '@/lib/db/session'

import { CheckInConfirm } from './CheckInConfirm'

/**
 * Where a driver's check-in QR leads. The host scans it with their phone's
 * camera, lands here signed in, sees whose booking it is, and confirms the
 * arrival. The driver opening their own code is told to show it to the host;
 * anyone else learns nothing about the booking.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Check in', robots: { index: false, follow: false } }

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${WRAP_NARROW} py-[clamp(110px,14vw,150px)]`}>
      <div className="rounded-[28px] border border-ink/10 bg-white p-6 shadow-[0_30px_60px_-40px_rgba(11,12,14,.35)] sm:p-9">{children}</div>
    </div>
  )
}

export default async function CheckInPage({ params }: { params: { token: string } }) {
  const token = typeof params.token === 'string' ? params.token : ''
  const userId = await getSessionUserId()
  if (!userId) redirect(`/login?redirect=${encodeURIComponent(`/check-in/${token}`)}`)

  const valid = token.length >= 16 && token.length <= 64
  if (valid) await sweepBookings()
  const booking = valid
    ? await prisma.chargerBooking.findUnique({
        where: { checkInToken: token },
        select: {
          id: true,
          status: true,
          date: true,
          startTime: true,
          endTime: true,
          chargerLabel: true,
          vehicle: true,
          userId: true,
          stationId: true,
          businessId: true,
          user: { select: { name: true } },
          business: { select: { businessName: true } },
          station: { select: { name: true } },
        },
      })
    : null

  // The same people checkInByToken lets confirm it: for a station, the plugpk
  // team; for a partner listing, its owner or a team member given Bookings.
  const isHost = booking
    ? booking.stationId
      ? (await getAdminActor()) !== null
      : booking.businessId !== null && (await loadListingFor(booking.businessId, 'bookings')) !== null
    : false
  if (!booking || (!isHost && booking.userId !== userId)) {
    return (
      <Shell>
        <h1 className="m-0 font-display text-[30px] font-normal leading-tight text-ink">This code cannot be used here.</h1>
        <p className="mb-0 mt-3 text-muted">
          It is not a valid check-in code, or you are not signed in as the host of this charger. Hosts: sign in with the listing owner&rsquo;s
          account, or a team account with access to Bookings, and scan again.
        </p>
      </Shell>
    )
  }

  const listing = booking.station?.name ?? booking.business?.businessName ?? 'Charger'
  const status = booking.status as BookingStatus
  const when = `${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}`

  if (!isHost) {
    return (
      <Shell>
        <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Your check-in code</p>
        <h1 className="m-0 mt-2 font-display text-[30px] font-normal leading-tight text-ink">Show this QR code to the host.</h1>
        <p className="mb-0 mt-3 text-muted">
          {listing} · {when}. The host scans it with their phone to check you in.
        </p>
        <Link href="/dashboard/bookings" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white">
          Back to my bookings
        </Link>
      </Shell>
    )
  }

  return (
    <Shell>
      <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Check-in · {listing}</p>
      <h1 className="m-0 mt-2 font-display text-[32px] font-normal leading-tight text-ink">{booking.user.name}</h1>
      <dl className="m-0 mt-5 grid gap-3 sm:grid-cols-2">
        {[
          ['Booking', when],
          ['Charger', booking.chargerLabel],
          ['Car', booking.vehicle ?? '—'],
          ['Status', BOOKING_STATUS_LABEL[status] ?? booking.status],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl bg-paper px-4 py-3">
            <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
            <dd className="m-0 mt-1 text-sm font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-6">
        {status === 'confirmed' ? (
          <CheckInConfirm token={token} label="Confirm arrival" />
        ) : status === 'no-show' ? (
          <>
            <p className="mb-3 mt-0 text-sm text-muted">This booking became a no-show after the grace period. If the driver is here now, you can still check them in.</p>
            <CheckInConfirm token={token} label="Driver is here — check in" />
          </>
        ) : status === 'checked-in' ? (
          <>
            <p className="mb-3 mt-0 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Checked in. Start charging when the car is plugged in.</p>
            <StartChargingButton bookingId={booking.id} />
          </>
        ) : status === 'charging' ? (
          <p className="m-0 rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-800">Charging. Complete the session from Bookings when the car leaves.</p>
        ) : status === 'pending' ? (
          <p className="m-0 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">This booking is not confirmed yet. Confirm it under Bookings first.</p>
        ) : (
          <p className="m-0 rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">This booking is {BOOKING_STATUS_LABEL[status]?.toLowerCase() ?? booking.status}; there is nothing to check in.</p>
        )}
      </div>

      <Link
        href={booking.stationId || !booking.businessId ? '/admin/bookings' : `/business/bookings?listing=${encodeURIComponent(booking.businessId)}`}
        className="mt-6 inline-flex text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        Open bookings
      </Link>
    </Shell>
  )
}
