// src/app/business/bookings/page.tsx
import type { Metadata } from 'next'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import { redirect } from 'next/navigation'
import Link from 'next/link'

import { FormCard } from '@/components/admin/network-kit'
import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { BizMotion, BizStat, BizStrip, Notice } from '@/components/business/host/biz-kit'
import { HostBookingList } from '@/components/business/host/HostBookingList'
import { HostSettingsForm } from '@/components/business/host/HostSettingsForm'
import { RequestList } from '@/components/business/host/RequestList'
import { listingHref } from '@/components/business/listing-state'
import { AT_CHARGER_STATUSES, karachiNow } from '@/lib/charger-host'
import { getPlatformPolicy } from '@/lib/db/booking-policy-store'
import { sweepBookings } from '@/lib/db/booking-sweep'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getHostBookings, getHostPastBookings, getHostSettings, getPayoutAccounts, getStationRequests } from '@/lib/db/host-queries'
import { can } from '@/lib/team-permissions'
import { cn } from '@/lib/utils'

/**
 * The host's bookings, in four views:
 *   Live & today — what is happening at the station today, cars charging now first in mind
 *   Upcoming     — what is booked from tomorrow
 *   Requests     — drivers asking to move a booking, or whether a charger is free
 *   Past         — the last 30 days: completed, no-shows, cancelled, declined
 * Each booking carries the host's tools — confirm, check in, extend, move,
 * cancel — and every one is checked on the server against the Bookings
 * permission. The price and slot rules drivers book against sit alongside.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Bookings' }

const TABS = [
  { key: 'live', label: 'Live & today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'requests', label: 'Requests' },
  { key: 'past', label: 'Past' },
] as const
type Tab = (typeof TABS)[number]['key']

export default async function BusinessBookingsPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[]; tab?: string | string[] }
}) {
  // Bookings are off for now (lib/bookings-live.ts).
  if (!BOOKINGS_LIVE) redirect('/business/dashboard')
  const portal = await requireOwnerPortal('/business/bookings', searchParams.listing, 'bookings')
  const { listing } = portal
  const today = karachiNow().date
  // Lapsed requests and no-shows are settled before anything is shown.
  await sweepBookings()
  const [settings, accounts, current, past, requests, platformPolicy] = await Promise.all([
    getHostSettings(listing.id),
    getPayoutAccounts(listing.id),
    getHostBookings(listing.id, today),
    getHostPastBookings(listing.id, today),
    getStationRequests(listing.id),
    getPlatformPolicy(),
  ])

  const todays = current.filter((booking) => booking.date === today && booking.status !== 'declined')
  const upcoming = current.filter((booking) => booking.date > today && (booking.status === 'pending' || booking.status === 'confirmed'))
  // Everything over, today's finished bookings included: Past is the history.
  const pastShown = past
  // At the charger now: checked in or charging, whatever day they were booked for.
  const charging = current.filter((booking) => AT_CHARGER_STATUSES.includes(booking.status)).length
  const refunds = [...current, ...past].filter((booking, index, all) => (booking.refundDue ?? 0) > 0 && !booking.refundSentAt && all.findIndex((b) => b.id === booking.id) === index)
  const refundTotal = refunds.reduce((sum, booking) => sum + (booking.refundDue ?? 0), 0)
  const pending = current.filter((booking) => booking.status === 'pending').length
  const payoutsHref = listingHref('/business/payouts', listing.id, portal.listings.length)
  const openRequests = requests.filter((request) => request.status === 'open').length
  const noShows = past.filter((booking) => booking.status === 'no-show').length

  const wanted = (Array.isArray(searchParams.tab) ? searchParams.tab[0] : searchParams.tab) as Tab | undefined
  const tab: Tab = TABS.some((item) => item.key === wanted) ? (wanted as Tab) : todays.length > 0 ? 'live' : 'upcoming'
  const tabHref = (key: Tab) => {
    const params = new URLSearchParams({ tab: key })
    if (portal.listings.length > 1) params.set('listing', listing.id)
    return `/business/bookings?${params.toString()}`
  }
  const counts: Record<Tab, number> = { live: todays.length, upcoming: upcoming.length, requests: openRequests, past: pastShown.length }

  return (
    <BusinessDashboardLayout
      title="Bookings"
      subtitle={
        charging > 0
          ? `${charging} car${charging === 1 ? '' : 's'} at the charger`
          : pending > 0
            ? `${pending} waiting for you to confirm`
            : 'Slots drivers have booked'
      }
      {...portalListings(portal)}
    >
      <BizMotion className="max-w-[1240px]">
        <BizStrip label="Bookings at a glance" cells={5}>
          <BizStat label="At the charger" dot={charging > 0 ? 'ok' : 'none'} value={charging} sub="Checked in or charging" lit={charging > 0} />
          <BizStat
            label="To confirm"
            dot={pending > 0 ? 'warn' : 'none'}
            value={pending}
            sub={pending > 0 ? 'Check the advance, then confirm' : 'Nothing waiting on you'}
            lit={pending > 0 && charging === 0}
          />
          <BizStat label="Requests" dot={openRequests > 0 ? 'warn' : 'none'} value={openRequests} sub={openRequests ? 'Drivers waiting for an answer' : 'None open'} />
          <BizStat
            label="Refunds to send"
            dot={refunds.length > 0 ? 'warn' : 'none'}
            value={refundTotal}
            unit="PKR"
            sub={refunds.length > 0 ? `${refunds.length} driver${refunds.length === 1 ? '' : 's'} waiting` : `${todays.length} booked today`}
          />
          <BizStat label="No-shows" value={noShows} sub="In the last 30 days" />
        </BizStrip>

        {listing.status !== 'approved' ? (
          <Notice title="Bookings open once you are live.">Drivers can book once your listing is live on the map.</Notice>
        ) : !settings.bookingEnabled ? (
          <Notice title="Bookings are switched off." tone="info">
            Drivers see your price but cannot reserve a slot. Turn on Take bookings to start.
          </Notice>
        ) : null}

        <div className="grid items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_400px]">
          <section aria-labelledby="bookings-view" className="order-2 min-w-0 xl:order-1">
            <h2 id="bookings-view" className="sr-only">
              {TABS.find((item) => item.key === tab)?.label}
            </h2>
            <nav aria-label="Bookings" data-biz-in="" className="mb-4 flex flex-wrap gap-1.5 rounded-2xl bg-white p-1.5 shadow-e1">
              {TABS.map((item) => (
                <Link
                  key={item.key}
                  href={tabHref(item.key)}
                  aria-current={item.key === tab ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[14px] font-semibold transition-colors',
                    item.key === tab ? 'bg-ink text-white' : 'text-ink hover:bg-chalk',
                  )}
                >
                  {item.label}
                  {counts[item.key] > 0 ? (
                    <span
                      className={cn(
                        'grid h-[22px] min-w-[22px] place-items-center rounded-full px-1.5 font-mono text-[11.5px]',
                        item.key === tab ? 'bg-volt text-ink' : item.key === 'requests' ? 'bg-[rgba(255,176,32,.25)] text-[#8a5a00]' : 'bg-chalk text-muted',
                      )}
                    >
                      {counts[item.key]}
                    </span>
                  ) : null}
                </Link>
              ))}
            </nav>

            {tab === 'live' ? (
              <HostBookingList
                bookings={todays}
                manage
                emptyTitle="Nothing booked for today"
                emptyText="Today’s bookings appear here, with check-in, extend and no-show as each one comes up."
              />
            ) : tab === 'upcoming' ? (
              <HostBookingList bookings={upcoming} manage />
            ) : tab === 'requests' ? (
              <RequestList requests={requests} />
            ) : (
              <HostBookingList
                bookings={pastShown}
                manage
                newestFirst
                emptyTitle="No past bookings yet"
                emptyText="Completed, cancelled and missed bookings from the last 30 days appear here."
              />
            )}
          </section>

          <FormCard
            aria-labelledby="pricing"
            className="order-1 xl:sticky xl:top-24 xl:order-2"
            title={<span id="pricing">Booking rules</span>}
            sub="When and how drivers can book."
            action={
              // Payout accounts exist only for booking advances, so they are
              // reached from here rather than from the sidebar. Owner only.
              can(portal.access, 'payouts') ? (
                <Link href={payoutsHref} className="btn btn--line btn--sm">
                  Payout accounts{accounts.length > 0 ? ` · ${accounts.length}` : ''}
                </Link>
              ) : null
            }
          >
            <div className="mt-[22px]">
              <HostSettingsForm
                key={listing.id}
                businessId={listing.id}
                initial={settings}
                hasPayoutAccount={accounts.length > 0}
                payoutsHref={can(portal.access, 'payouts') ? payoutsHref : undefined}
                platformPolicy={platformPolicy}
                editable={{
                  pricing: can(portal.access, 'pricing'),
                  slots: can(portal.access, 'slots'),
                  schedule: can(portal.access, 'schedule'),
                }}
                weeklyHoursHref={listing.weeklyHours ? listingHref('/business/schedule', listing.id, portal.listings.length) : undefined}
                pricingHref={listingHref('/business/pricing', listing.id, portal.listings.length)}
              />
            </div>
          </FormCard>
        </div>
      </BizMotion>
    </BusinessDashboardLayout>
  )
}
