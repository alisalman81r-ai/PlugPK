import Link from 'next/link'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import { redirect } from 'next/navigation'

import { FormCard } from '@/components/admin/network-kit'
import { PlatformPolicyForm } from '@/components/admin/PlatformPolicyForm'
import { HostBookingList } from '@/components/business/host/HostBookingList'
import { EmptyCard, Ico, Page, PageHead, k, rise } from '@/components/admin/people/kit'
import { BOOKING_STATUS_LABEL, formatDateLabel, karachiNow } from '@/lib/charger-host'
import { getPlatformPolicy } from '@/lib/db/booking-policy-store'
import { sweepBookings } from '@/lib/db/booking-sweep'
import { getStationBookings, getTeamStationRequests, getUnsentRefunds } from '@/lib/db/host-queries'
import { RequestList } from '@/components/business/host/RequestList'
import { getPaymentAccounts } from '@/lib/db/listing-fee'
import { formatPkr } from '@/lib/listing-application'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

/**
 * Bookings, for the Super Admin.
 *
 * The booking policy every listing starts from; refunds owed to drivers and
 * not yet sent, across every listing, so none is forgotten; and the bookings
 * at the team's own stations, which the team hosts — confirming each once the
 * advance shows in plugpk's account, checking drivers in, recording sessions.
 * A partner's bookings are run by the partner.
 */
export default async function AdminBookingsPage() {
  await requireAdminPage()
  // Bookings are off for now (lib/bookings-live.ts).
  if (!BOOKINGS_LIVE) redirect('/admin')
  await sweepBookings()
  const [bookings, refunds, policy, requests] = await Promise.all([
    getStationBookings(karachiNow().date),
    getUnsentRefunds(),
    getPlatformPolicy(),
    getTeamStationRequests(),
  ])
  const pending = bookings.filter((booking) => booking.status === 'pending').length
  const refundTotal = refunds.reduce((sum, booking) => sum + (booking.refundDue ?? 0), 0)
  const notice = rise(1)

  return (
    <Page>
      <PageHead
        title="Bookings"
        help={
          <>
            <b>The booking workflow:</b> Pending → Confirmed → Checked in → Charging → Completed, or Cancelled / No-show. Requests not confirmed
            in time are cancelled automatically, and a driver who does not check in by the end of the grace period becomes a no-show.
          </>
        }
        description={
          [pending > 0 && `${pending} station booking${pending === 1 ? '' : 's'} to confirm`, refunds.length > 0 && `${refunds.length} refund${refunds.length === 1 ? '' : 's'} not yet sent`]
            .filter(Boolean)
            .join(' · ') || 'Booking rules, refunds and the bookings at your stations.'
        }
      />

      {getPaymentAccounts().length === 0 ? (
        <div className={k('notice', notice.className)} style={notice.style}>
          <Ico n="alert" />
          <div>
            <b>Station bookings are switched off.</b>
            <span>No plugpk payment account is set (PAYMENT_* in the environment), so no station can take bookings yet.</span>
          </div>
        </div>
      ) : null}

      <div style={{ maxWidth: 1080 }} className="grid gap-[18px]">
        <FormCard
          id="platform-policy"
          title="Platform booking policy"
          sub="The default cancellation, grace-period and no-show rules for every listing. A host can change any value for their own listing; each booking keeps the rules it was made under."
        >
          <div className="mt-[22px]">
            <PlatformPolicyForm initial={policy} />
          </div>
        </FormCard>

        <FormCard
          id="refunds"
          title={`Refunds not yet sent${refunds.length ? ` · ${formatPkr(refundTotal)}` : ''}`}
          sub="Money owed back to drivers — cancellations, lapsed requests, no-shows and advances bigger than the bill — that the host has not marked as sent."
        >
          {refunds.length === 0 ? (
            <p className="mb-0 mt-[18px] text-sm text-muted">Nothing owed. Every refund due has been marked as sent.</p>
          ) : (
            <ul className="m-0 mt-[18px] grid list-none gap-2 p-0">
              {refunds.map((refund) => (
                <li key={refund.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/[.09] bg-paper px-4 py-3">
                  <span className="min-w-0">
                    <Link href={refund.listingHref} className="block font-semibold text-ink hover:underline">
                      {refund.listingName}
                    </Link>
                    <span className="block text-[13px] text-muted">
                      {refund.driver.name} · {refund.driver.email} · booking {formatDateLabel(refund.date)} · {BOOKING_STATUS_LABEL[refund.status] ?? refund.status}
                    </span>
                  </span>
                  <b className="font-mono text-ink">{formatPkr(refund.refundDue ?? 0)}</b>
                </li>
              ))}
            </ul>
          )}
        </FormCard>

        {requests.length > 0 ? (
          <section aria-labelledby="station-requests">
            <h2 id="station-requests" className="mb-3 mt-4 font-display text-[26px] font-normal text-ink">
              Driver requests at your stations
            </h2>
            <RequestList requests={requests} />
          </section>
        ) : null}

        <section aria-labelledby="station-bookings">
          <h2 id="station-bookings" className="mb-3 mt-4 font-display text-[26px] font-normal text-ink">
            Station bookings
          </h2>
          {bookings.length === 0 ? (
            <EmptyCard icon="calok" title="No station bookings yet." text="They appear here as soon as a driver books a slot." />
          ) : (
            <HostBookingList bookings={bookings} manage />
          )}
        </section>
      </div>
    </Page>
  )
}
