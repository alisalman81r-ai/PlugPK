// src/app/api/app/feed/route.ts
//
// The community as it is now, for the mobile app: the latest posts with their
// replies and like counts, and each club's member count. The app ships with a
// snapshot of these (data.js) for instant, offline first paint, then swaps this
// in — so a post made on the website or another phone shows up, and an admin's
// edit or deletion reaches the app too.
//
// Signed in, it is this member's view: each post and reply says who wrote it
// (authorId, for blocking) and whether it is theirs (mine), posts and replies
// by members they blocked are left out, and \`blocked\` lists those members so
// they can be unblocked. Signed out, mine is false and nothing is hidden.
//
// Paging, for "Load more" as the website's community board has it:
//   ?before=<postId>             the next 100 older posts (same shape; \`more\` says if there are others)
//   ?post=<postId>&after=<id>    the next 100 replies on one post: { ok, comments, more }
// Each post says \`moreComments\` when it has replies beyond the first 100.

import { prisma } from '@/lib/db/client'
import { json } from '@/lib/db/app-api'
import { id } from '@/lib/app-portal/request'
import { getBlockedMembers } from '@/lib/db/moderation-queries'
import { getSessionUserId } from '@/lib/db/session'

export const dynamic = 'force-dynamic'

const parsePhotos = (raw: string) => {
  try {
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list.filter((p): p is string => typeof p === 'string') : []
  } catch {
    return []
  }
}
// "/images/x.jpg" → "x.jpg", as data.js stores it; uploads keep their full path.
const photo = (path: string) => path.replace(/^\/images\//, '')

const PAGE = 100

type CommentRow = { id: string; userId: string; userName: string; content: string; createdAt: Date }
const commentOut = (userId: string | null) => (comment: CommentRow) => ({
  id: comment.id,
  authorId: comment.userId,
  mine: userId !== null && comment.userId === userId,
  name: comment.userName,
  text: comment.content,
  likes: 0,
  date: comment.createdAt,
})

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const userId = await getSessionUserId()
  const blocked = userId ? await getBlockedMembers(userId) : []
  const hidden = new Set(blocked.map((member) => member.id))

  // One post's replies after a given one, oldest first.
  const postId = id(params.get('post'))
  if (postId) {
    const after = id(params.get('after'))
    const rows = await prisma.comment
      .findMany({
        where: { postId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        ...(after ? { cursor: { id: after }, skip: 1 } : {}),
        take: PAGE + 1,
        select: { id: true, userId: true, userName: true, content: true, createdAt: true },
      })
      // A cursor reply deleted since the page loaded: nothing more to show.
      .catch(() => [])
    return json({
      ok: true,
      comments: rows.slice(0, PAGE).filter((comment) => !hidden.has(comment.userId)).map(commentOut(userId)),
      more: rows.length > PAGE,
    })
  }

  const before = id(params.get('before'))
  const [posts, likes, clubs, clubMembers, paidMembers] = await Promise.all([
    prisma.communityPost
      .findMany({
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(before ? { cursor: { id: before }, skip: 1 } : {}),
        take: PAGE + 1,
        include: {
          comments: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: PAGE + 1 },
        },
      })
      .catch(() => []),
    prisma.postLike.groupBy({ by: ['postId'], _count: { _all: true } }),
    prisma.club.findMany({ select: { id: true, name: true, city: true, description: true } }),
    prisma.clubMember.groupBy({ by: ['clubId'], _count: { _all: true } }),
    prisma.membership.groupBy({ by: ['scopeId'], where: { scope: 'club', status: 'active' }, _count: { _all: true } }),
  ])

  const likeCount = new Map(likes.map((row) => [row.postId, row._count._all]))
  const members = new Map(clubMembers.map((row) => [row.clubId, row._count._all]))
  const paid = new Map(paidMembers.map((row) => [row.scopeId, row._count._all]))

  return json({
    posts: posts
      .slice(0, PAGE)
      .filter((post) => !hidden.has(post.userId))
      .map((post) => ({
        id: post.id,
        slug: post.slug,
        authorId: post.userId,
        mine: userId !== null && post.userId === userId,
        name: post.userName,
        car: post.userVehicle,
        title: post.title,
        body: post.content,
        category: post.category,
        photos: parsePhotos(post.photos).map(photo),
        likes: likeCount.get(post.id) ?? 0,
        date: post.createdAt,
        comments: post.comments.slice(0, PAGE).filter((comment) => !hidden.has(comment.userId)).map(commentOut(userId)),
        moreComments: post.comments.length > PAGE,
      })),
    more: posts.length > PAGE,
    clubs: clubs.map((club) => ({
      ...club,
      members: (members.get(club.id) ?? 0) + (paid.get(club.id) ?? 0),
    })),
    blocked,
  })
}
