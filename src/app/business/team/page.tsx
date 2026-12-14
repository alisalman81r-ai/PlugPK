// src/app/business/team/page.tsx
import type { Metadata } from 'next'

import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { TeamManager } from '@/components/business/team/TeamManager'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getTeamPage } from '@/lib/db/team-queries'

/**
 * The owner's team: operators, what each may do on which stations, and the
 * activity log of every change made in the portal.
 *
 * Owner only — `team` is never grantable — so an operator who types this
 * address is sent back to the Overview by requireOwnerPortal.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Team' }

export default async function BusinessTeamPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[] }
}) {
  const portal = await requireOwnerPortal('/business/team', searchParams.listing, 'team')
  const team = await getTeamPage(portal.user.id)

  return (
    <BusinessDashboardLayout
      title="Team"
      subtitle="Operators who help run your stations, and everything changed in the portal"
      {...portalListings(portal)}
    >
      <TeamManager members={team.members} listings={team.listings} activity={team.activity} />
    </BusinessDashboardLayout>
  )
}
