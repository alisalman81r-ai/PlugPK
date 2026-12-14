// src/app/business/schedule/page.tsx
import type { Metadata } from 'next'

import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { ScheduleManager } from '@/components/business/schedule/ScheduleManager'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getOpenClosures } from '@/lib/db/closure-queries'

/**
 * Opening hours: the station's week, and the holidays, maintenance windows and
 * closures planned ahead. For the owner and for operators given Opening
 * hours — the same check every action here repeats.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Opening hours' }

export default async function BusinessSchedulePage({
  searchParams,
}: {
  searchParams: { listing?: string | string[] }
}) {
  const portal = await requireOwnerPortal('/business/schedule', searchParams.listing, 'schedule')
  const { listing } = portal
  const closures = await getOpenClosures(listing.id)

  return (
    <BusinessDashboardLayout
      title="Opening hours"
      subtitle="When drivers can charge and book here"
      {...portalListings(portal)}
    >
      <ScheduleManager key={listing.id} businessId={listing.id} week={listing.weeklyHours} closures={closures} />
    </BusinessDashboardLayout>
  )
}
