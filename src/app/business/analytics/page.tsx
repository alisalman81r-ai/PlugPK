// src/app/business/analytics/page.tsx
import type { Metadata } from 'next'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'

import { BookingAnalyticsPanel } from '@/components/business/BookingAnalyticsPanel'
import { BusinessAnalytics } from '@/components/business/BusinessAnalytics'
import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { ANALYTICS_RANGES, getBookingAnalytics, type AnalyticsRange } from '@/lib/db/booking-analytics'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getBusinessAnalytics } from '@/lib/db/queries'

/**
 * Analytics: first what the station's bookings add up to — bookings,
 * utilisation, energy sold, estimated revenue, peak hours — then how drivers
 * find the listing (views, directions, reviews). For the owner and operators
 * given Analytics.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Analytics' }

export default async function BusinessAnalyticsPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[]; days?: string | string[] }
}) {
  // Signed out goes to sign-in; an account with no listing is sent to list one.
  const portal = await requireOwnerPortal('/business/analytics', searchParams.listing, 'analytics')
  const { listing } = portal
  const wanted = Number(Array.isArray(searchParams.days) ? searchParams.days[0] : searchParams.days)
  const days: AnalyticsRange = (ANALYTICS_RANGES as readonly number[]).includes(wanted) ? (wanted as AnalyticsRange) : 30
  const [analytics, bookings] = await Promise.all([getBusinessAnalytics(listing.id), getBookingAnalytics(listing.id, days)])
  const rangeHref = (value: number) => {
    const params = new URLSearchParams({ days: String(value) })
    if (portal.listings.length > 1) params.set('listing', listing.id)
    return `/business/analytics?${params.toString()}`
  }

  return (
    <BusinessDashboardLayout title="Analytics" subtitle="How your station is doing" {...portalListings(portal)}>
      {BOOKINGS_LIVE ? <BookingAnalyticsPanel data={bookings} rangeHref={rangeHref} /> : null}
      <div className="mt-2 px-1">
        <h2 className="m-0 font-display text-[26px] font-normal leading-[1.1] text-ink">Your listing</h2>
        <p className="m-0 mt-1.5 text-[14px] text-muted">How drivers find you: views of your page and taps on Navigate.</p>
      </div>
      <BusinessAnalytics analytics={analytics} isLive={listing.status === 'approved'} />
    </BusinessDashboardLayout>
  )
}
