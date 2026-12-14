// src/lib/db/business-queries.ts
import 'server-only'

import { redirect } from 'next/navigation'

import { parseAmenities } from '@/lib/amenities'
import { parseWeek } from '@/lib/weekly-hours'
import { allowedPages, can, type PortalAccess, type PortalNeed } from '@/lib/team-permissions'

import { parseChargers } from './business-listing'
import { prisma } from './client'
import { getAccessMap } from './portal-access'
import type { BusinessRow } from './queries'
import { getCurrentUser } from './session-actions'

/**
 * Reads for the business owner's portal.
 *
 * Every portal page used to take `businesses[0]` and stop there, so an owner
 * with two listings could never manage the second. Pages now take a
 * `?listing=<id>` parameter, and this module is the one place that decides
 * which listing it names — only ever one of the signed-in account's own, with
 * the newest as the default when the parameter is missing or not theirs.
 */

export interface OwnerListing extends BusinessRow {
  /** The operator's reason, shown when the listing was not approved. */
  reviewNote: string | null
  reviewedAt: string | null
}

/**
 * The listings with these ids, newest first. The portal passes every listing
 * the account can open — its own and the ones it operates (portal-access.ts).
 */
export async function getOwnerListings(ids: string[]): Promise<OwnerListing[]> {
  if (ids.length === 0) return []
  const rows = await prisma.business.findMany({
    where: { id: { in: ids } },
    orderBy: { createdAt: 'desc' },
  })

  return rows.map((row) => ({
    id: row.id,
    ownerName: row.ownerName,
    email: row.email,
    phone: row.phone,
    businessName: row.businessName,
    businessType: row.businessType,
    city: row.city,
    address: row.address,
    website: row.website,
    description: row.description,
    lat: row.lat,
    lng: row.lng,
    chargers: parseChargers(row.chargers),
    amenities: parseAmenities(row.amenities), weeklyHours: parseWeek(row.weeklyHours),
    status: row.status,
    isVerified: row.isVerified,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    userId: row.userId,
    reviewNote: row.reviewNote,
    // Dates cannot cross into a Client Component payload unserialised.
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }))
}

export interface OwnerPortal {
  user: { id: string; name: string; email: string }
  listings: OwnerListing[]
  listing: OwnerListing
  /** What the account may do on the listing shown. */
  access: PortalAccess
  /** The same, for every listing in `listings`. */
  accessById: Record<string, PortalAccess>
  /** The account owns at least one listing (and so may add more). */
  ownsAny: boolean
  /** The account also lists services, so the portal offers the switch. */
  hasServices: boolean
}

/**
 * Gate and loader for every charger page under /business except sign-up.
 *
 * Signed out goes to sign-in and back. An account with no charger listing of
 * its own and none it operates goes to the portal's front door, which sends a
 * service provider to their side of the portal and offers anyone else both
 * ways to list.
 *
 * `need` is what the page requires. An operator who was not given it is sent
 * to the Overview of the same listing with a note saying why — the check is
 * here, on the server, not only in the sidebar.
 */
export async function requireOwnerPortal(
  path: string,
  requested?: string | string[],
  need?: PortalNeed,
): Promise<OwnerPortal> {
  const user = await getCurrentUser()
  if (!user) redirect(`/login?redirect=${encodeURIComponent(path)}`)

  const portal = await loadOwnerPortal(user, requested)
  if (!portal) redirect('/business')

  if (need && !can(portal.access, need)) {
    const back = new URLSearchParams({ denied: need })
    if (portal.listings.length > 1) back.set('listing', portal.listing.id)
    redirect(`/business/dashboard?${back.toString()}`)
  }

  return portal
}

/**
 * The portal for an account already known to be signed in, or null when it
 * has no charger listing of its own and none it operates. What
 * requireOwnerPortal reads, without its redirects, so the phone app's API
 * (src/app/api/app/business) can answer the same question with JSON. The
 * `need` check is the caller's: `can(portal.access, need)`.
 */
export async function loadOwnerPortal(
  user: OwnerPortal['user'],
  requested?: string | string[],
): Promise<OwnerPortal | null> {
  const accessMap = await getAccessMap(user.id)
  const [listings, services] = await Promise.all([
    getOwnerListings([...accessMap.keys()]),
    prisma.eVService.count({ where: { userId: user.id } }),
  ])
  const first = listings[0]
  if (!first) return null

  const wanted = Array.isArray(requested) ? requested[0] : requested
  const listing = listings.find((item) => item.id === wanted) ?? first
  const access = accessMap.get(listing.id)!

  const accessById = Object.fromEntries(listings.map((item) => [item.id, accessMap.get(item.id)!]))
  const ownsAny = listings.some((item) => accessMap.get(item.id)?.role === 'owner')

  return { user, listings, listing, access, accessById, ownsAny, hasServices: services > 0 }
}

/** The shape the portal layout and sidebar take. */
export function portalListings(portal: OwnerPortal) {
  return {
    listing: {
      id: portal.listing.id,
      name: portal.listing.businessName,
      type: portal.listing.businessType,
      city: portal.listing.city,
      status: portal.listing.status,
    },
    listings: portal.listings.map((item) => ({
      id: item.id,
      name: item.businessName,
      status: item.status,
    })),
    mode: 'chargers' as const,
    canSwitch: portal.hasServices,
    access: {
      role: portal.access.role,
      ownerName: portal.access.ownerName,
      pages: allowedPages(portal.access),
      canAddListing: portal.ownsAny,
    },
  }
}
