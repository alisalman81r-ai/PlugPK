// src/app/admin/(protected)/connectors/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { ConnectorForm } from '@/components/admin/ConnectorForm'
import { AddLink, EmptyCard } from '@/components/admin/network-kit'
import { saveConnector } from '@/lib/db/actions'
import { getStationOptions } from '@/lib/db/queries'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

export default async function NewConnectorPage({ searchParams }: { searchParams: { station?: string } }) {
  await requireAdminPage()
  const stations = await getStationOptions()
  // Opened from a station's Chargers section: that station is preselected and
  // saving returns to it.
  const fromStation = stations.find((station) => station.id === searchParams.station)
  const back = fromStation ? `/admin/stations/${fromStation.id}#station-chargers` : '/admin/connectors'

  async function create(stationId: string, form: FormData) {
    'use server'
    return saveConnector(null, stationId, form)
  }

  return (
    <>
      <AdminHeader
        title={fromStation ? `Add connector · ${fromStation.name}` : 'Add connector'}
        backHref={back}
        description="Appears on the station's public page and counts toward its ports."
      />

      {stations.length === 0 ? (
        // A connector cannot exist without a station, so send them to the
        // step that has to happen first rather than showing an empty picker.
        <div className="max-w-[560px]">
          <EmptyCard icon="bolt" title="No stations yet." text="A connector belongs to a station, so there is nothing to attach this to.">
            <div className="mt-[18px]">
              <AddLink href="/admin/stations/new">Add a station first</AddLink>
            </div>
          </EmptyCard>
        </div>
      ) : (
        <ConnectorForm stations={stations} stationId={fromStation?.id} action={create} returnTo={back} />
      )}
    </>
  )
}
