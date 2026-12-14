// src/lib/db/moderation-queries.ts
import 'server-only'

import type { BlockedMember } from '@/lib/community-moderation'

import { prisma } from './client'

/**
 * Whom a member has blocked. The ids hide those authors' posts and replies
 * from this member: in the app's feed on the server, on the website in the
 * browser after render (the community pages are cached and shared).
 */
export async function getBlockedIds(userId: string): Promise<string[]> {
  const rows = await prisma.userBlock.findMany({ where: { blockerId: userId }, select: { blockedId: true } })
  return rows.map((row) => row.blockedId)
}

/** The blocked list, newest first, for unblocking. */
export async function getBlockedMembers(userId: string): Promise<BlockedMember[]> {
  const rows = await prisma.userBlock.findMany({
    where: { blockerId: userId },
    orderBy: { createdAt: 'desc' },
    select: { blockedId: true, blockedName: true },
  })
  return rows.map((row) => ({ id: row.blockedId, name: row.blockedName }))
}

/**
 * The name to show for a community author, or null when nobody by that id has
 * an account, a post or a reply. Authors are not always accounts: seeded posts
 * carry a name and an id with no User row behind them.
 */
export async function findAuthorName(userId: string): Promise<string | null> {
  const [user, post, comment] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
    prisma.communityPost.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { userName: true } }),
    prisma.comment.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { userName: true } }),
  ])
  return user?.name ?? post?.userName ?? comment?.userName ?? null
}
