// src/app/business/faults/page.tsx
import type { Metadata } from 'next'

import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { BizMotion, BizStat, BizStrip, Notice } from '@/components/business/host/biz-kit'
import { FaultList } from '@/components/business/host/FaultList'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getBusinessFaults } from '@/lib/db/fault-queries'

/**
 * Problems drivers have reported with this listing's chargers. The host looks
 * into each one, marks it fixed (the driver reads the note) or not a fault,
 * and can take the charger out of service straight from the report.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Fault reports' }

export default async function BusinessFaultsPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[] }
}) {
  const portal = await requireOwnerPortal('/business/faults', searchParams.listing, 'availability')
  const { listing } = portal
  const faults = await getBusinessFaults(listing.id)
  const fresh = faults.filter((fault) => fault.status === 'open').length
  const looking = faults.filter((fault) => fault.status === 'acknowledged').length
  const fixed = faults.filter((fault) => fault.status === 'resolved').length

  return (
    <BusinessDashboardLayout
      title="Fault reports"
      subtitle={fresh + looking > 0 ? `${fresh + looking} open` : 'Problems drivers report with your chargers'}
      {...portalListings(portal)}
    >
      <BizMotion className="max-w-[1080px]">
        <BizStrip label="Fault reports at a glance" cells={3}>
          <BizStat label="New" dot={fresh > 0 ? 'warn' : 'none'} value={fresh} sub={fresh > 0 ? 'Not looked at yet' : 'Nothing new'} lit={fresh > 0} />
          <BizStat label="Being looked at" dot={looking > 0 ? 'blue' : 'none'} value={looking} sub="You said you are on it" />
          <BizStat label="Fixed" dot="ok" value={fixed} sub="Closed with a note to the driver" />
        </BizStrip>

        <Notice title="Drivers see open reports on your listing." tone="info">
          A charger with a report shows “A driver reported a problem” with the time, until you mark it fixed or not a fault. If it cannot be
          used, mark it out of service so nobody books it.
        </Notice>

        <FaultList faults={faults} target={{ kind: 'business', businessId: listing.id }} />
      </BizMotion>
    </BusinessDashboardLayout>
  )
}
