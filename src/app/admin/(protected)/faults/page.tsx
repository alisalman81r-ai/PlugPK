// src/app/admin/(protected)/faults/page.tsx
import { FaultList } from '@/components/business/host/FaultList'
import { Page, PageHead } from '@/components/admin/people/kit'
import { OPEN_FAULT_STATUSES } from '@/lib/charger-status'
import { getAllFaults } from '@/lib/db/fault-queries'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

/**
 * Every fault report drivers have made: the team's own stations, which the
 * team handles, and partners' listings, which partners handle from their
 * portal — listed here so a report nobody is answering can be followed up.
 * The team can take one of its own chargers out of service from a report; a
 * partner's charger status stays the partner's to set.
 */
export default async function AdminFaultsPage() {
  await requireAdminPage()
  const faults = await getAllFaults('all')
  const open = faults.filter((fault) => OPEN_FAULT_STATUSES.includes(fault.status)).length

  return (
    <Page>
      <PageHead
        title="Fault reports"
        help={
          <>
            <b>Problems drivers report from a charger&apos;s page.</b> Reports on plugpk&apos;s own stations are yours to handle. Partners
            handle reports on their listings from their portal; they are shown here so nothing goes unanswered.
          </>
        }
        description={open > 0 ? `${open} open.` : 'No open reports.'}
      />
      <div style={{ maxWidth: 1080 }}>
        <FaultList faults={faults} target={{ kind: 'team' }} />
      </div>
    </Page>
  )
}
