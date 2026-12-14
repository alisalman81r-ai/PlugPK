// src/lib/db/portal-access.ts
import 'server-only'

import { randomUUID } from 'node:crypto'

import {
  can,
  cleanPermissions,
  TEAM_PERMISSIONS,
  type PortalAccess,
  type PortalNeed,
  type PortalRole,
} from '@/lib/team-permissions'

import { prisma } from './client'
import { getSessionUserId } from './session'

/**
 * Who may do what on which charger listing — the one place that decides.
 *
 * Before teams, every portal page and action asked "is business.userId the
 * signed-in account?". Now a listing can also be worked on by the operators
 * its owner invited, each with the permissions the owner chose. Every portal
 * page (requireOwnerPortal) and every portal action (loadListingFor) asks
 * here, on the server, on every request — so an operator removed by the owner
 * loses access on their next click, and hiding a link in the sidebar is never
 * the only thing between an operator and a section they were not given.
 */

export interface PortalActor {
  id: string
  name: string
  role: PortalRole
}

/** Every listing the account can open in the portal, with its access. */
export async function getAccessMap(userId: string): Promise<Map<string, PortalAccess>> {
  const [me, owned, seats] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.business.findMany({ where: { userId }, select: { id: true } }),
    prisma.businessTeamMember.findMany({
      where: { userId, status: 'active' },
      select: {
        ownerId: true,
        permissions: true,
        allListings: true,
        owner: { select: { name: true } },
        listings: { select: { businessId: true } },
      },
    }),
  ])

  const map = new Map<string, PortalAccess>()
  const ownerAccess: PortalAccess = { role: 'owner', permissions: [...TEAM_PERMISSIONS], ownerName: me?.name ?? '' }
  for (const row of owned) map.set(row.id, ownerAccess)

  // An operator on every listing of an owner sees ones added later too, so
  // those are looked up now rather than stored.
  const everyListingOf = seats.filter((seat) => seat.allListings).map((seat) => seat.ownerId)
  const ownersListings = everyListingOf.length
    ? await prisma.business.findMany({ where: { userId: { in: everyListingOf } }, select: { id: true, userId: true } })
    : []

  for (const seat of seats) {
    const ids = seat.allListings
      ? ownersListings.filter((row) => row.userId === seat.ownerId).map((row) => row.id)
      : seat.listings.map((link) => link.businessId)
    const permissions = cleanPermissions(seat.permissions)
    for (const id of ids) {
      // Your own listing is yours whatever team you are also on.
      if (map.get(id)?.role === 'owner') continue
      map.set(id, { role: 'operator', permissions, ownerName: seat.owner.name })
    }
  }
  return map
}

/** Whether the account has anything to open in the charger side of the portal. */
export async function hasChargerPortal(userId: string): Promise<boolean> {
  const [owned, seats] = await Promise.all([
    prisma.business.count({ where: { userId } }),
    prisma.businessTeamMember.count({ where: { userId, status: 'active' } }),
  ])
  return owned + seats > 0
}

/**
 * Loads a listing with what the signed-in account may do on it, or null when
 * it may do nothing at all. Null whether the listing does not exist or is
 * simply not theirs, so an action cannot be used to learn which ids are real.
 */
export async function loadListingAccess(businessId: unknown) {
  const userId = await getSessionUserId()
  if (!userId || typeof businessId !== 'string' || !businessId) return null

  const business = await prisma.business.findUnique({ where: { id: businessId } })
  if (!business || !business.userId) return null

  const me = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } })
  if (!me) return null

  if (business.userId === userId) {
    return {
      business,
      actor: { id: userId, name: me.name, role: 'owner' as const },
      access: { role: 'owner' as const, permissions: [...TEAM_PERMISSIONS] },
    }
  }

  const seat = await prisma.businessTeamMember.findFirst({
    where: {
      userId,
      ownerId: business.userId,
      status: 'active',
      OR: [{ allListings: true }, { listings: { some: { businessId } } }],
    },
    select: { permissions: true },
  })
  if (!seat) return null
  return {
    business,
    actor: { id: userId, name: me.name, role: 'operator' as const },
    access: { role: 'operator' as const, permissions: cleanPermissions(seat.permissions) },
  }
}

/** loadListingAccess, narrowed to accounts that may do `need`. */
export async function loadListingFor(businessId: unknown, need: PortalNeed) {
  const found = await loadListingAccess(businessId)
  if (!found || !can(found.access, need)) return null
  return found
}

/**
 * Records a change on a listing, for the owner's activity log. Never throws:
 * a log that failed to write must not undo the change it describes.
 */
export async function logActivity(
  businessId: string,
  actor: PortalActor,
  action: string,
  summary: string,
): Promise<void> {
  try {
    await prisma.businessActivity.create({
      data: {
        id: randomUUID(),
        businessId,
        actorId: actor.id,
        actorName: actor.name.slice(0, 80),
        actorRole: actor.role,
        action: action.slice(0, 60),
        summary: summary.slice(0, 300),
      },
    })
  } catch (error) {
    console.error('[activity] not recorded:', error)
  }
}
