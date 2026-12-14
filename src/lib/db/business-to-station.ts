// src/lib/db/business-to-station.ts
import { isDown } from '@/lib/charger-status'
import type { ConnectorType, OperatingHours, Station } from '@/lib/types'

import { chargerReport } from './business-listing'

import type { BusinessRow } from './queries'

/**
 * Turns a business listing into the Station shape the rest of the app renders.
 *
 * Listings arrive from two tables — stations entered by an operator and
 * businesses that applied through the public form — but every card, pin, filter
 * and detail page speaks Station. Mapping here means none of them need to know
 * about the second table.
 *
 * This lives in its own module because both the map feed and the public listing
 * page need it. Keeping two copies is how a listing ends up looking like one
 * thing on the map and another when you open it.
 */

const KNOWN_CONNECTORS: ConnectorType[] = ['CCS2', 'CHAdeMO', 'Type2', 'GBT', 'Type1']

/** How long a host's "ports free" report stands before it is too old to call availability. */
export const FREE_PORTS_FRESH_HOURS = 4

export function isFreshReport(at: string, now = Date.now()): boolean {
  const time = Date.parse(at)
  return Number.isFinite(time) && now - time < FREE_PORTS_FRESH_HOURS * 60 * 60 * 1000
}

/**
 * For a listing whose owner has not set a week on the Opening hours page yet.
 * OperatingHours has no optional members. Rather than assert an empty object through the type,
 * every day is marked closed and is24Hours false — visibly "not stated"
 * instead of an accidental claim that somewhere is open around the clock.
 */
export const HOURS_UNKNOWN: OperatingHours = {
  is24Hours: false,
  monday: { open: '', close: '', isClosed: true },
  tuesday: { open: '', close: '', isClosed: true },
  wednesday: { open: '', close: '', isClosed: true },
  thursday: { open: '', close: '', isClosed: true },
  friday: { open: '', close: '', isClosed: true },
  saturday: { open: '', close: '', isClosed: true },
  sunday: { open: '', close: '', isClosed: true },
}

export interface BusinessRating {
  rating: number
  reviewCount: number
}

export function businessToStation(
  business: BusinessRow,
  rating: BusinessRating = { rating: 0, reviewCount: 0 },
): Station {
  // Only photos an operator has approved are published. `undefined` is a row
  // saved before photo review existed, when approving the listing was the
  // review; every photo saved since carries an explicit status, and a new or
  // replaced one is `pending` (see cleanChargers) — so an owner editing a live
  // listing cannot put an unreviewed picture in front of drivers.
  const photos = business.chargers
    .flatMap((charger) => [
      charger.photoStatus === 'approved' || charger.photoStatus === undefined ? charger.photo : undefined,
      charger.portPhotoStatus === 'approved' ? charger.portPhoto : undefined,
    ])
    .filter((photo): photo is string => typeof photo === 'string' && photo.length > 0)

  const closed = Boolean(business.closure)

  const connectors = business.chargers.map((charger, index) => {
    const type = KNOWN_CONNECTORS.includes(charger.connectorType as ConnectorType)
      ? (charger.connectorType as ConnectorType)
      : 'Type2'
    const ports = Math.max(1, charger.ports || 1)

    // A charger the host has reported offline or out of service — or any
    // charger while the whole site is closed — is offline for every filter and
    // count downstream; one with no word from the host keeps the old default.
    // The status drivers see is worked out later, with bookings, closures and
    // fault reports, by applyLiveStatus.
    const report = chargerReport(charger)
    const down = closed || isDown(report?.status)
    // A free-port report counts only while it is recent; an old one is history, not availability.
    const freeReport =
      !down && typeof charger.freePorts === 'number' && charger.freePortsAt && isFreshReport(charger.freePortsAt)
        ? Math.min(Math.max(0, charger.freePorts), ports)
        : null

    return {
      id: charger.id ?? `${business.id}-c${index}`,
      stationId: business.id,
      type,
      maxPowerKw: charger.maxPowerKw || 0,
      ports,
      // This feed carries no live occupancy. Showing every port free is a
      // claim; showing the count it has is a fact, so availability mirrors
      // the installed total until an operator says otherwise.
      availablePorts: down ? 0 : (freeReport ?? ports),
      status: down ? ('offline' as const) : ('available' as const),
      compatibleVehicles: [],
      ...(report ? { report } : {}),
      ...(freeReport !== null ? { hostFreePorts: freeReport, hostFreePortsAt: charger.freePortsAt } : {}),
    }
  })

  const downCount = connectors.filter((connector) => connector.status === 'offline').length
  const stationStatus =
    connectors.length > 0 && downCount === connectors.length ? 'offline' : downCount > 0 ? 'limited' : 'available'

  return {
    id: business.id,
    slug: business.id,
    name: business.businessName,
    description: business.description ?? undefined,
    address: {
      street: business.address ?? '',
      area: business.city,
      city: business.city,
      province: '',
      country: 'Pakistan',
    },
    coordinates: { lat: business.lat as number, lng: business.lng as number },
    connectors,
    // What the owner says is there; the Station shape marks each as available.
    amenities: business.amenities.map((type) => ({ type, available: true })),
    // The week the owner set on the Opening hours page; "not given" until then.
    operatingHours: business.weeklyHours ?? HOURS_UNKNOWN,
    // Whatever the owner uploaded against their chargers. Without this the
    // upload would be a picture nobody outside the dashboard ever sees, which
    // is not what somebody photographing their charger is trying to do.
    photos,
    coverPhoto: photos[0],
    // Earned from reviews on this listing. A newly approved one has none, so it
    // starts at zero rather than borrowing a score.
    rating: rating.rating,
    reviewCount: rating.reviewCount,
    status: stationStatus,
    // Approved with an approved photo makes a listing live on the map; that is
    // not the same as verified. Verified is the team's own switch in the admin,
    // the same as for stations (lib/station-verification.ts).
    isVerified: business.isVerified,
    verifiedAt: business.verifiedAt ?? undefined,
    // The network label is what the map shows under the name, so a home charger
    // says so rather than being presented as a commercial site. Someone
    // deciding whether to drive there should know it is a driveway.
    network: business.businessType === 'home' ? 'Home charger' : 'Partner business',
    phone: business.phone ?? undefined,
    website: business.website ?? undefined,
    businessId: business.id,
    ...(business.closure ? { temporaryClosure: business.closure } : {}),
    createdAt: business.createdAt,
    updatedAt: business.createdAt,
  }
}
