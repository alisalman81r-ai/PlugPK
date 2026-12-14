// src/lib/db/moderation-actions.ts
'use server'

import { randomUUID } from 'node:crypto'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'

import { isReportReason, type BlockedMember, type ReportTarget } from '@/lib/community-moderation'

import { prisma } from './client'
import { findAuthorName, getBlockedIds, getBlockedMembers } from './moderation-queries'
import { checkLimits, retryMessage } from './rate-limit'
import { getSessionUserId } from './session'

/**
 * Reporting posts and replies, and blocking members, from the website and the
 * app (/api/app/sync `post.report`, `comment.report`, `user.block`).
 *
 * Google Play's user-generated content policy and the App Store's guideline
 * 1.2 ask for both in any app with user posts: a way to report objectionable
 * content that a person then acts on (Admin › Community › Reports), and a way
 * to block an abusive member.
 *
 * As everywhere in the community, the member is read from the session, never
 * taken from the caller.
 */

export interface ModerationResult {
  ok: boolean
  message: string
  /** Set when the caller is not signed in, so the app can show its sign-in. */
  signedOut?: boolean
  /** True only when this call changed something (a new report, a new or removed block). */
  changed?: boolean
}

const HOUR = 60 * 60

const SIGNED_OUT = (what: string): ModerationResult => ({ ok: false, signedOut: true, message: `Sign in to ${what}.` })

const ALREADY: ModerationResult = { ok: true, message: 'You’ve already reported this. Thanks.' }

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 100

/**
 * Reports a post or a reply for an admin to review.
 *
 * One report per member per item: a second one is not an error, it says it
 * was already reported. The member's own posts and replies cannot be reported.
 */
export async function reportCommunityContent(
  targetType: ReportTarget,
  targetId: string,
  reason: string,
): Promise<ModerationResult> {
  const userId = await getSessionUserId()
  if (!userId) return SIGNED_OUT('report')

  const noun = targetType === 'comment' ? 'reply' : 'post'
  if ((targetType !== 'post' && targetType !== 'comment') || !validId(targetId)) {
    return { ok: false, message: `That ${noun} could not be found.` }
  }
  if (!isReportReason(reason)) return { ok: false, message: 'Choose why you are reporting it.' }

  const target =
    targetType === 'post'
      ? await prisma.communityPost.findUnique({ where: { id: targetId }, select: { id: true, userId: true } })
          .then((post) => (post ? { authorId: post.userId, postId: post.id } : null))
      : await prisma.comment.findUnique({ where: { id: targetId }, select: { userId: true, postId: true } })
          .then((comment) => (comment ? { authorId: comment.userId, postId: comment.postId } : null))
  if (!target) return { ok: false, message: `That ${noun} no longer exists.` }
  if (target.authorId === userId) return { ok: false, message: `You can’t report your own ${noun}.` }

  // Before the rate limit, so asking again never uses up a member's reports.
  const existing = await prisma.communityReport.findUnique({
    where: { reporterId_targetType_targetId: { reporterId: userId, targetType, targetId } },
    select: { id: true },
  })
  if (existing) return ALREADY

  const limit = await checkLimits([{ key: `report:user:${userId}`, limit: 20, windowSeconds: HOUR }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many reports') }

  try {
    await prisma.communityReport.create({
      data: { id: randomUUID(), targetType, targetId, postId: target.postId, reason, reporterId: userId },
    })
  } catch (error) {
    // The same report from a second tab or a retried request.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return ALREADY
    throw error
  }

  revalidatePath('/admin/community')
  revalidatePath('/admin')
  return { ok: true, changed: true, message: 'Thanks for reporting this. Our team will review it.' }
}

/**
 * Blocks (on) or unblocks (off) a member. Their posts and replies are hidden
 * from the member who blocked them, nowhere else. Both directions can be
 * repeated safely: blocking twice leaves one block.
 */
export async function setUserBlock(blockedId: string, on: boolean): Promise<ModerationResult> {
  const userId = await getSessionUserId()
  if (!userId) return SIGNED_OUT(on ? 'block members' : 'manage blocked members')
  if (!validId(blockedId)) return { ok: false, message: 'That member could not be found.' }
  if (blockedId === userId) return { ok: false, message: 'You can’t block yourself.' }

  const limit = await checkLimits([{ key: `block:user:${userId}`, limit: 60, windowSeconds: HOUR }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds) }

  if (!on) {
    const removed = await prisma.userBlock.findUnique({
      where: { blockerId_blockedId: { blockerId: userId, blockedId } },
      select: { blockedName: true },
    })
    const { count } = await prisma.userBlock.deleteMany({ where: { blockerId: userId, blockedId } })
    return { ok: true, changed: count > 0, message: removed ? `You unblocked ${removed.blockedName}.` : 'That member is not blocked.' }
  }

  const name = await findAuthorName(blockedId)
  if (!name) return { ok: false, message: 'That member could not be found.' }

  const { count } = await prisma.userBlock.createMany({
    data: [{ blockerId: userId, blockedId, blockedName: name }],
    skipDuplicates: true,
  })
  return { ok: true, changed: count > 0, message: `You blocked ${name}. You won’t see their posts or replies.` }
}

/** The ids the signed-in member has blocked; none when signed out. */
export async function getMyBlockedIds(): Promise<string[]> {
  const userId = await getSessionUserId()
  return userId ? getBlockedIds(userId) : []
}

/** The signed-in member's blocked list, for unblocking. */
export async function getMyBlockedMembers(): Promise<BlockedMember[]> {
  const userId = await getSessionUserId()
  return userId ? getBlockedMembers(userId) : []
}
