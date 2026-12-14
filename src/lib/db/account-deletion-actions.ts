// src/lib/db/account-deletion-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { verifyPassword } from '@/lib/passwords'
import { parsePostPhotos } from '@/lib/upload-urls'

import { parseChargers, photoUrls } from './business-listing'
import { prisma } from './client'
import { checkLimits, keyPart, retryMessage } from './rate-limit'
import { clearSession, getSessionUserId } from './session'
import { discard } from './upload-store'

/**
 * A member deleting their own account, from Account settings.
 *
 * Required by the privacy page's promise, and by Google Play and the App Store
 * for any app with sign-up.
 *
 * ── Everything goes ────────────────────────────────────────────────────
 *
 * The account and everything it put on the site are removed, not anonymised:
 *
 *   - removed explicitly, because nothing in the schema would cascade:
 *     reviews, community posts (with their comments and likes), comments and
 *     likes on other people's posts (those posts' counts corrected), charger
 *     listings and service listings they own, meeting requests, and their
 *     activity log rows (AppEvent carries their email);
 *   - removed by the schema's cascade when the user row goes: bookings,
 *     memberships, saved stations, cars, saved routes, club seats, email
 *     codes, linked Google / Apple accounts, station requests, fault reports,
 *     and teams they own;
 *   - their seat on someone else's team is released (SetNull).
 *
 * A charger listing takes its own chargers, photos, reviews, bookings and
 * payment records with it (Business cascades). Photo files and the avatar are
 * deleted from storage after the database commit, so a failure there leaves a
 * stray file, never a broken listing.
 *
 * The admin audit log keeps its rows: it is the team's record of what was
 * done, not the member's content.
 *
 * Refused for an admin, as in the portal: remove the role first, so the last
 * operator cannot lock everyone out by accident.
 *
 * Identity comes only from the session. The confirmation is the account's
 * password, or for an account with none (Google / Apple), typing DELETE.
 * Everything runs in one transaction, so a failure halfway changes nothing.
 */

export interface DeleteAccountResult {
  ok: boolean
  message?: string
}

export async function deleteMyAccount(input: {
  password?: string
  confirmText?: string
}): Promise<DeleteAccountResult> {
  const userId = await getSessionUserId()
  if (!userId)
    return {
      ok: false,
      message: 'Your session has ended. Sign in again, then retry.',
    }

  const limit = await checkLimits([
    {
      key: `delete-account:${keyPart(userId)}`,
      limit: 5,
      windowSeconds: 15 * 60,
    },
  ])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds) }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true, isAdmin: true, avatar: true },
    })
    if (!user) return { ok: false, message: 'That account no longer exists.' }

    if (user.passwordHash) {
      const password = String(input?.password ?? '')
      if (!password || !(await verifyPassword(password, user.passwordHash))) {
        return { ok: false, message: 'That password is not right.' }
      }
    } else if (
      String(input?.confirmText ?? '')
        .trim()
        .toUpperCase() !== 'DELETE'
    ) {
      return { ok: false, message: 'Type DELETE to confirm.' }
    }

    if (user.isAdmin) {
      return {
        ok: false,
        message: 'This is an admin account. Ask another admin to remove your admin role first.',
      }
    }

    const [ownPosts, businesses, otherComments, otherLikes, ownComments] = await Promise.all([
      prisma.communityPost.findMany({
        where: { userId },
        select: { id: true, photos: true },
      }),
      prisma.business.findMany({
        where: { userId },
        select: { id: true, chargers: true },
      }),
      prisma.comment.groupBy({
        by: ['postId'],
        where: { userId },
        _count: { _all: true },
      }),
      prisma.postLike.findMany({
        where: { userId },
        select: { postId: true },
      }),
      prisma.comment.findMany({ where: { userId }, select: { id: true } }),
    ])
    const ownPostIds = new Set(ownPosts.map((post) => post.id))
    const photos = businesses.flatMap((business) => photoUrls(parseChargers(business.chargers)))
    const postPhotos = ownPosts.flatMap((post) => parsePostPhotos(post.photos))

    await prisma.$transaction([
      // Counts on posts that stay: their comments and likes there are going.
      ...otherComments
        .filter((row) => !ownPostIds.has(row.postId))
        .map((row) =>
          prisma.communityPost.update({
            where: { id: row.postId },
            data: { commentCount: { decrement: row._count._all } },
          }),
        ),
      ...otherLikes
        .filter((like) => !ownPostIds.has(like.postId))
        .map((like) =>
          prisma.communityPost.update({
            where: { id: like.postId },
            data: { likeCount: { decrement: 1 } },
          }),
        ),
      /*
        Reports on what is about to go (their posts, the replies on them, their
        own replies) are settled as removed, so Admin › Reports does not keep
        asking about content that no longer exists. Reports they made, and
        blocks they made, cascade with the account; blocks of them are removed
        so their name does not stay in anyone's blocked list.
      */
      prisma.communityReport.updateMany({
        where: {
          status: 'new',
          OR: [
            { postId: { in: [...ownPostIds] } },
            { targetType: 'comment', targetId: { in: ownComments.map((comment) => comment.id) } },
          ],
        },
        data: { status: 'resolved', resolution: 'removed', resolvedAt: new Date() },
      }),
      prisma.userBlock.deleteMany({ where: { blockedId: userId } }),
      prisma.comment.deleteMany({ where: { userId } }),
      prisma.postLike.deleteMany({ where: { userId } }),
      // Their posts; comments and likes on them cascade.
      prisma.communityPost.deleteMany({ where: { userId } }),
      prisma.review.deleteMany({ where: { userId } }),
      // Their listings, each taking its chargers, reviews, bookings and records.
      prisma.business.deleteMany({ where: { userId } }),
      prisma.eVService.deleteMany({ where: { userId } }),
      prisma.meetingRequest.deleteMany({ where: { userId } }),
      prisma.appEvent.deleteMany({ where: { userId } }),
      // As an operator on someone else's listing, their name was copied onto
      // its change history and any closures they set. Those rows belong to the
      // owner's listing and stay; the name on them goes.
      prisma.businessActivity.updateMany({
        where: { actorId: userId },
        data: { actorId: null, actorName: 'Deleted member' },
      }),
      prisma.businessClosure.updateMany({
        where: { createdById: userId },
        data: { createdById: null, createdByName: 'Deleted member' },
      }),
      // Everything else tied to the account cascades with the row.
      prisma.user.delete({ where: { id: userId } }),
    ])

    clearSession()

    // Files last: the rows that pointed at them are gone.
    for (const url of photos) await discard('chargers', url).catch(() => undefined)
    for (const url of postPhotos) await discard('posts', url).catch(() => undefined)
    if (user.avatar) await discard('avatars', user.avatar).catch(() => undefined)

    revalidatePath('/')
    revalidatePath('/map')
    revalidatePath('/community')
    revalidatePath('/services')
    revalidatePath('/admin/members')
    revalidatePath('/admin/businesses')
    revalidatePath('/admin/stations')

    return {
      ok: true,
      message: 'Your account and everything in it have been deleted.',
    }
  } catch (error) {
    console.error('[account] deleteMyAccount failed', error)
    return {
      ok: false,
      message: 'Something went wrong. Nothing was changed; try again.',
    }
  }
}
