// src/app/admin/(protected)/stations/[id]/page.tsx
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'

import { AdminHeader } from '@/components/admin/AdminHeader'
import { ActivityPanel } from '@/components/admin/ActivityPanel'
import { AddLink, FORM_COL, FormCard, Ico, Note, StatusPill } from '@/components/admin/network-kit'
import { StationForm } from '@/components/admin/StationForm'
import { StationPhotoManager } from '@/components/admin/StationPhotoManager'
import { ChargerStatusBoard } from '@/components/business/host/ChargerStatusBoard'
import { HostSettingsForm } from '@/components/business/host/HostSettingsForm'
import { chargerLabel } from '@/lib/charger-host'
import { NOT_REPORTED } from '@/lib/charger-status'
import { saveStation } from '@/lib/db/actions'
import { prisma } from '@/lib/db/client'
import { getPlatformPolicy } from '@/lib/db/booking-policy-store'
import { getStationBookingSettings } from '@/lib/db/host-queries'
import { getPaymentAccounts } from '@/lib/db/listing-fee'
import { hostChargerLive } from '@/lib/db/live-status'
import { getStationById } from '@/lib/db/queries'
import { isSampleListing } from '@/lib/sample-listings'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

export default async function EditStationPage({ params }: { params: { id: string } }) {
  await requireAdminPage()
  const station = await getStationById(params.id)
  if (!station) notFound()
  const [bookingSettings, connectors, platformPolicy, checkedBy] = await Promise.all([
    getStationBookingSettings(station.id),
    prisma.connector.findMany({
      where: { stationId: station.id },
      orderBy: { id: 'asc' },
      select: { id: true, type: true, maxPowerKw: true, ports: true, availablePorts: true, status: true, liveStatus: true, liveStatusAt: true },
    }),
    getPlatformPolicy(),
    // Who last verified it: shown in the admin only, so not on the public Station.
    prisma.station.findUnique({ where: { id: station.id }, select: { verifiedBy: true } }),
  ])
  const live = await hostChargerLive({ kind: 'station', stationId: station.id, connectors })

  async function update(form: FormData) {
    'use server'
    return saveStation(params.id, form)
  }

  return (
    <>
      <AdminHeader
        title={station.name}
        backHref="/admin/stations"
        description={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-2">
            Editing a published station.
            <StatusPill status={station.status} />
          </span>
        }
        action={
          <a
            href={`/station/${station.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[46px] items-center gap-2.5 whitespace-nowrap rounded-full border border-ink/[.09] bg-white px-5 text-sm font-semibold text-ink no-underline transition-colors duration-200 hover:border-ink [&_svg]:h-[18px] [&_svg]:w-[18px]"
          >
            <Ico name="ext" />
            View on the live site
          </a>
        }
      />

      <div className="grid gap-3.5">
        <StationForm station={station} verifiedBy={checkedBy?.verifiedBy} action={update} />

        {/* The chargers at this station: type, peak power and ports. These are
            what the station list counts as Connectors, Ports free and Peak. */}
        <div className={FORM_COL}>
          <FormCard
            id="station-chargers"
            title="Chargers"
            sub="Each connector's type, peak power and ports. The map, the station page and the Connectors, Ports free and Peak columns all read from these."
            action={<AddLink href={`/admin/connectors/new?station=${encodeURIComponent(station.id)}`}>Add connector</AddLink>}
          >
            <div className="mt-[22px]">
              {connectors.length === 0 ? (
                <Note tone="warn">No chargers yet. Add one so drivers can see the plug type, power and ports.</Note>
              ) : (
                <ul className="grid gap-2">
                  {connectors.map((connector) => (
                    <li key={connector.id}>
                      <Link
                        href={`/admin/connectors/${connector.id}`}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/[.09] bg-white px-4 py-3 text-sm no-underline transition-colors duration-200 hover:border-ink"
                      >
                        <span className="font-semibold text-ink">
                          {connector.type} · {connector.maxPowerKw > 0 ? `${connector.maxPowerKw} kW` : 'power not stated'}
                        </span>
                        <span className="inline-flex items-center gap-3 text-muted">
                          {connector.availablePorts} of {connector.ports} {connector.ports === 1 ? 'port' : 'ports'} free
                          <StatusPill status={connector.status} />
                          <span className="font-semibold text-ink">Edit</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </FormCard>
        </div>

        <div className={FORM_COL}>
          <StationPhotoManager stationId={station.id} stationName={station.name} photos={station.photos} />
        </div>

        {/* What each charger is doing now. The team reports for its own
            stations, as a partner does from their portal. */}
        {connectors.length > 0 && !isSampleListing(station.id) ? (
          <div className={FORM_COL}>
            <FormCard
              id="station-status"
              title="Charger status now"
              sub="Available, occupied, reserved, offline or out of service. Drivers see it on the station page and the map, with when it was set."
            >
              <div className="mt-[22px]">
                <ChargerStatusBoard
                  target={{ kind: 'station' }}
                  faultsHref="/admin/faults"
                  chargers={connectors.map((connector, index) => ({
                    id: connector.id,
                    label: chargerLabel({ connectorType: connector.type, maxPowerKw: connector.maxPowerKw }, index),
                    reported: live[index]?.reported ?? null,
                    reportedAt: live[index]?.reportedAt ?? null,
                    live: live[index]?.live ?? NOT_REPORTED,
                  }))}
                />
              </div>
            </FormCard>
          </div>
        ) : null}

        {/* The team hosts its own stations: this is where one starts taking
            bookings. Drivers book exactly as at a partner's charger. */}
        <div className={FORM_COL}>
          {BOOKINGS_LIVE ? (
          <FormCard
            id="station-bookings"
            title="Bookings"
            sub="Let drivers book this station by car and charge level. Each booking lasts as long as the charge needs, and no charger takes more cars at once than it has ports."
          >
            <div className="mt-[22px]">
              {isSampleListing(station.id) ? (
                <Note tone="warn">This is a sample listing, not a real site, so it cannot take bookings.</Note>
              ) : (
                <HostSettingsForm
                  stationId={station.id}
                  initial={bookingSettings}
                  hasPayoutAccount={getPaymentAccounts().length > 0}
                  platformPolicy={platformPolicy}
                />
              )}
            </div>
          </FormCard>
          ) : null}

          <ActivityPanel targetType="station" targetId={station.id} />
        </div>
      </div>
    </>
  )
}
