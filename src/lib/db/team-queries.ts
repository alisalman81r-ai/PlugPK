// src/lib/db/team-queries.ts
import 'server-only'

import { createHash } from 'node:crypto'

import { cleanPermissions, type TeamPermission } from '@/lib/team-permissions'

import { prisma } from './client'

/**
 * Reads for the owner's Team page and the operator's invite page.
 * The writes, and every check on who may make them, are in team-actions.ts.
 */

/** An invite link works for this long after it is sent. */
export const INVITE_DAYS = 7

export function hashInvite(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function inviteExpired(sentAt: Date | null, now = new Date()): boolean {
  return !sentAt || now.getTime() - sentAt.getTime() > INVITE_DAYS * 24 * 60 * 60 * 1000
}

export interface TeamMemberView {
  id: string
  name: string
  email: string
  status: 'invited' | 'active'
  /** The invite was sent more than INVITE_DAYS ago and has not been accepted. */
  expired: boolean
  permissions: TeamPermission[]
  allListings: boolean
  listingIds: string[]
  invitedAt: string | null
  acceptedAt: string | null
}

export interface ActivityView {
  id: string
  listingId: string
  listingName: string
  actorName: string
  actorRole: 'owner' | 'operator'
  summary: string
  at: string
}

export interface TeamPage {
  members: TeamMemberView[]
  /** The owner's own listings — the only ones they can give access to. */
  listings: { id: string; name: string; city: string }[]
  activity: ActivityView[]
}

export async function getTeamPage(ownerId: string, activityLimit = 60): Promise<TeamPage> {
  const [members, listings] = await Promise.all([
    prisma.businessTeamMember.findMany({
      where: { ownerId, status: { in: ['invited', 'active'] } },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
      include: { listings: { select: { businessId: true } } },
    }),
    prisma.business.findMany({
      where: { userId: ownerId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, businessName: true, city: true },
    }),
  ])

  const names = new Map(listings.map((row) => [row.id, row.businessName]))
  const activity =
    listings.length === 0
      ? []
      : await prisma.businessActivity.findMany({
          where: { businessId: { in: listings.map((row) => row.id) } },
          orderBy: { createdAt: 'desc' },
          take: activityLimit,
        })

  const now = new Date()
  return {
    members: members.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      status: row.status === 'active' ? 'active' : 'invited',
      expired: row.status === 'invited' && inviteExpired(row.inviteSentAt, now),
      permissions: cleanPermissions(row.permissions),
      allListings: row.allListings,
      listingIds: row.listings.map((link) => link.businessId).filter((id) => names.has(id)),
      invitedAt: row.inviteSentAt?.toISOString() ?? null,
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
    })),
    listings: listings.map((row) => ({ id: row.id, name: row.businessName, city: row.city })),
    activity: activity.map((row) => ({
      id: row.id,
      listingId: row.businessId,
      listingName: names.get(row.businessId) ?? 'A station',
      actorName: row.actorName,
      actorRole: row.actorRole === 'operator' ? 'operator' : 'owner',
      summary: row.summary,
      at: row.createdAt.toISOString(),
    })),
  }
}

export type InviteState =
  | { state: 'missing' }
  | { state: 'expired'; ownerName: string }
  | {
      state: 'open'
      id: string
      email: string
      name: string
      ownerName: string
      permissions: TeamPermission[]
      /** The stations it covers, by name. Empty with allListings. */
      listingNames: string[]
      allListings: boolean
    }

/** What an invite link opens, read by its token. */
export async function getInvite(token: string): Promise<InviteState> {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return { state: 'missing' }
  const row = await prisma.businessTeamMember.findUnique({
    where: { inviteHash: hashInvite(token) },
    include: {
      owner: { select: { name: true } },
      listings: { select: { business: { select: { businessName: true } } } },
    },
  })
  if (!row || row.status !== 'invited') return { state: 'missing' }
  if (inviteExpired(row.inviteSentAt)) return { state: 'expired', ownerName: row.owner.name }
  return {
    state: 'open',
    id: row.id,
    email: row.email,
    name: row.name,
    ownerName: row.owner.name,
    permissions: cleanPermissions(row.permissions),
    listingNames: row.listings.map((link) => link.business.businessName),
    allListings: row.allListings,
  }
}
