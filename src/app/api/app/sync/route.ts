// src/app/api/app/sync/route.ts
//
// Every write the mobile app makes, one `type` at a time: saved stations,
// garage, clubs, posts, comments, likes, reviews, routes, partner meeting
// requests, business and service listings, the profile photo, reporting
// posts, replies and listing photos, blocking members, reviews (writing and
// deleting), listing views and directions, and deleting the account. Each one goes through the website's own
// server action — the same validation, rate limits and revalidation — and is
// written to the admin's "Mobile app" feed (AppEvent).
//
// Toggles on the website (save, like) are sent here as the state the app wants
// ("on": true/false), so a retried request can never flip it back.

import { fileFromDataUrl, id, num, str, type Body } from '@/lib/app-portal/request'
import { COMMUNITY_LIMITS } from '@/lib/constants'
import { deleteMyAccount } from '@/lib/db/account-deletion-actions'
import { prisma } from '@/lib/db/client'
import { FORBIDDEN, json, recordAppEvent, sameOrigin } from '@/lib/db/app-api'
import { createComment, createPost, joinClub, leaveClub, togglePostLike } from '@/lib/db/community-actions'
import { addMyCar, removeMyCar, setPrimaryCatalogueCar } from '@/lib/db/garage-actions'
import { recordBusinessDirections, recordBusinessView, registerBusiness, saveMyChargers } from '@/lib/db/business-actions'
import { requestMeeting } from '@/lib/db/meeting-actions'
import { reportCommunityContent, setUserBlock } from '@/lib/db/moderation-actions'
import { reportBusinessPhoto } from '@/lib/db/actions'
import { deleteMyReview, submitReview } from '@/lib/db/review-actions'
import { removeMyRoute, saveMyRoute } from '@/lib/db/route-actions'
import { reverseGeocode } from '@/lib/geocode-actions'
import { getSessionUserId } from '@/lib/db/session'
import { selfLoggedRoute } from '@/lib/db/site-events'
import { applyToListService } from '@/lib/db/service-application-actions'
import { toggleSavedStation } from '@/lib/db/session-actions'
import { removeMyAvatar, uploadChargerPhoto, uploadMyAvatar } from '@/lib/db/upload-actions'

export const dynamic = 'force-dynamic'


// This route writes its own activity rows (recordAppEvent), one per app
// gesture, so the website actions it calls do not record them again
// (site-events.ts).
export function POST(request: Request) {
  return selfLoggedRoute(() => handlePost(request))
}

async function handlePost(request: Request) {
  if (!sameOrigin(request)) return FORBIDDEN()

  let body: Body
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, message: 'Something went wrong. Please try again.' }, 400)
  }

  const userId = await getSessionUserId()
  const user = userId
    ? await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true } })
    : null
  const log = (type: string, targetType: string, targetId: string | null | undefined, summary: string) =>
    recordAppEvent({ userId: user?.id, userEmail: user?.email, type, targetType, targetId, summary })
  const who = user?.name ?? 'Someone'
  /**
   * A charger listing sent from the app, in the feed once: a retried step, or
   * the photo step after the listing step, never adds a second row. The name
   * is read from the listing, not the request, which may not carry it.
   */
  const logListing = async (businessId: string) => {
    // A cheap early exit for the common retry; the fixed id below is what
    // actually guarantees one row when two requests race past this check.
    if ((await prisma.appEvent.count({ where: { type: 'business.register', targetId: businessId } })) > 0) return
    const listing = await prisma.business.findUnique({ where: { id: businessId }, select: { businessName: true } })
    if (!listing) return
    await recordAppEvent({
      userId: user?.id,
      userEmail: user?.email,
      type: 'business.register',
      targetType: 'business',
      targetId: businessId,
      summary: `${who} listed “${listing.businessName}” for review`,
      onceKey: `business.register:${businessId}`,
    })
  }

  switch (body.type) {
    // ── Saved stations ───────────────────────────────────────────────
    case 'station.save': {
      const listingId = id(body.id)
      if (!user) return json({ ok: false, message: 'Sign in to save a station.' })
      const want = body.on === true
      const has = (await prisma.savedStation.count({ where: { userId: user.id, listingId } })) > 0
      if (want !== has) {
        const result = await toggleSavedStation(listingId)
        if (!result.ok) return json(result)
      }
      await log(want ? 'station.save' : 'station.unsave', 'station', listingId, `${who} ${want ? 'saved' : 'unsaved'} a station`)
      return json({ ok: true })
    }

    // ── Garage: the app sends its whole list and the main car ────────
    case 'garage.set': {
      if (!user) return json({ ok: false, message: 'Sign in to keep your garage.' })
      const want = Array.isArray(body.cars) ? body.cars.map(id).filter(Boolean).slice(0, 10) : []
      const primary = id(body.primary)
      const rows = await prisma.userVehicle.findMany({ where: { userId: user.id }, select: { id: true, vehicleId: true } })
      for (const row of rows) {
        if (!want.includes(row.vehicleId)) await removeMyCar(row.id)
      }
      const have = new Set(rows.map((row) => row.vehicleId))
      for (const carId of want) {
        if (!have.has(carId)) await addMyCar(carId)
      }
      if (primary && want.includes(primary)) await setPrimaryCatalogueCar(primary)
      await log('garage.update', 'member', user.id, `${who} updated their garage (${want.length} car${want.length === 1 ? '' : 's'})`)
      return json({ ok: true })
    }

    // ── Clubs ────────────────────────────────────────────────────────
    case 'club.join':
    case 'club.leave': {
      const clubId = id(body.id)
      const result = body.type === 'club.join' ? await joinClub(clubId) : await leaveClub(clubId)
      if (result.ok) {
        const club = await prisma.club.findUnique({ where: { id: clubId }, select: { name: true } })
        await log(body.type, 'club', clubId, `${who} ${body.type === 'club.join' ? 'joined' : 'left'} ${club?.name ?? 'a club'}`)
      }
      return json(result)
    }

    // ── Community ────────────────────────────────────────────────────
    case 'post.create': {
      const form = new FormData()
      form.set('title', str(body.title, 300))
      form.set('content', str(body.content, 10_000))
      form.set('category', str(body.category, 40))
      /*
        Photos, as on the website: `photos` is a list of data URLs, at most
        COMMUNITY_LIMITS.photos. createPost does the rest (the count, storing
        each as WebP without its metadata, removing them if the post fails).
        A photo that can't be read is refused rather than dropped, so a post
        never goes up missing a picture the member chose. The whole request
        must stay under the host's 4.5 MB body limit, so the app shrinks each
        photo first, as the website does (shrink-image.ts: 1600 px, JPEG).
      */
      const photos = Array.isArray(body.photos) ? body.photos : []
      if (photos.length > COMMUNITY_LIMITS.photos) {
        return json({ ok: false, message: `A post can have up to ${COMMUNITY_LIMITS.photos} photos.` })
      }
      for (const [index, dataUrl] of photos.entries()) {
        // A data URL longer than 3,000,000 characters is cut here, but what is
        // left still decodes to over 2 MB, which fileFromDataUrl refuses, so an
        // oversized photo gets the message below, never a broken image.
        const file = fileFromDataUrl(str(dataUrl, 3_000_000), `photo-${index + 1}`)
        if (!file) return json({ ok: false, message: `Photo ${index + 1} could not be used. Try another.` })
        form.append('photos', file)
      }
      const result = await createPost(form)
      if (!result.ok || !result.slug) return json(result)
      const post = await prisma.communityPost.findUnique({ where: { slug: result.slug }, select: { id: true, title: true } })
      await log('post.create', 'post', post?.id, `${who} posted “${post?.title ?? ''}”`)
      return json({ ok: true, id: post?.id, slug: result.slug })
    }

    case 'comment.create': {
      const postId = id(body.postId)
      const result = await createComment(postId, str(body.text, 4_000))
      if (result.ok) {
        const post = await prisma.communityPost.findUnique({ where: { id: postId }, select: { title: true } })
        await log('comment.create', 'post', postId, `${who} replied on “${post?.title ?? 'a post'}”`)
      }
      return json(result)
    }

    /*
      Report a post or a reply ({ id, reason }), for an admin to act on in
      Admin › Community › Reports. reason is one of REPORT_REASONS
      (src/lib/community-moderation.ts): spam, abuse, wrong-info, other.
      Reporting the same item again is ok: true with "already reported"; the
      member's own post or reply is refused.
    */
    case 'post.report':
    case 'comment.report': {
      const targetType = body.type === 'post.report' ? 'post' : 'comment'
      const targetId = id(body.id)
      const result = await reportCommunityContent(targetType, targetId, str(body.reason, 40))
      if (result.changed) {
        await log(body.type, targetType, targetId, `${who} reported a ${targetType === 'post' ? 'post' : 'reply'}`)
      }
      return json(result)
    }

    /*
      Block (on: true) or unblock (on: false) a community member by the
      authorId the feed gives each post and reply. Their posts and replies then
      leave this member's feed; the feed's \`blocked\` list is for unblocking.
    */
    case 'user.block': {
      const on = body.on !== false
      const result = await setUserBlock(id(body.userId), on)
      // The feed never says whom: that is between the member and the blocked.
      if (result.changed) await log('user.block', 'member', null, `${who} ${on ? 'blocked' : 'unblocked'} a member`)
      return json(result)
    }

    case 'post.like': {
      const postId = id(body.id)
      if (!user) return json({ ok: false, message: 'Sign in to like posts.' })
      const want = body.on === true
      const has = (await prisma.postLike.count({ where: { postId, userId: user.id } })) > 0
      if (want !== has) {
        const result = await togglePostLike(postId)
        if (!result.ok) return json(result)
      }
      await log(want ? 'post.like' : 'post.unlike', 'post', postId, `${who} ${want ? 'liked' : 'unliked'} a post`)
      return json({ ok: true })
    }

    // ── Reviews ──────────────────────────────────────────────────────
    /*
      A review of a station or of a partner's listing. The app shows both on
      its map and sends either id as stationId, so which one it is is decided
      here: a partner listing is a Business row, not a Station. Without this a
      review of a partner listing was refused as "not open for reviews".
    */
    case 'review.create': {
      const targetId = id(body.stationId)
      const rating = Math.round(num(body.rating))
      const station = await prisma.station.findUnique({ where: { id: targetId }, select: { name: true } })
      const listing = station ? null : await prisma.business.findUnique({ where: { id: targetId }, select: { businessName: true } })
      const result = await submitReview(listing ? 'business' : 'station', targetId, rating, str(body.text, 1_000), str(body.car, 120))
      if (result.ok) {
        const name = station?.name ?? listing?.businessName ?? 'a station'
        await log('review.create', 'review', targetId, `${who} rated ${name} ${rating}★`)
      }
      return json(result)
    }

    /** Deletes one of the member's own reviews ({ id }), as /dashboard/reviews does. */
    case 'review.delete': {
      const reviewId = id(body.id)
      const result = await deleteMyReview(reviewId)
      if (result.ok) await log('review.delete', 'review', reviewId, `${who} deleted a review`)
      return json(result.needsSignIn ? { ...result, signedOut: true } : result)
    }

    /*
      Reports a photo on a partner's listing ({ listingId, photo, reason }) for
      an admin to review (Admin › Businesses), as the photo gallery's Report
      does on the website. photo is the URL exactly as the listing gives it.
    */
    case 'photo.report': {
      if (!user) return json({ ok: false, signedOut: true, message: 'Sign in to report a photo.' })
      const listingId = id(body.listingId)
      const result = await reportBusinessPhoto(listingId, str(body.photo, 1_000), str(body.reason, 300))
      // A repeat report comes back ok with its own message, and is not logged twice.
      if (result.ok && !result.message) await log('photo.report', 'business', listingId, `${who} reported a listing photo`)
      return json(result.ok ? { ok: true, message: result.message ?? 'Thanks. Our team will check that photo.' } : result)
    }

    /*
      A partner's listing was opened ({ id }), or its Directions was tapped:
      the counts on the partner's Analytics. Signed in or not, counted once per
      device per day (views) or hour (directions), exactly as on the website.
      Never written to the activity feed: it is a counter, not an action.
    */
    case 'listing.view':
    case 'listing.directions': {
      const listingId = id(body.id)
      if (listingId) {
        if (body.type === 'listing.view') await recordBusinessView(listingId)
        else await recordBusinessDirections(listingId)
      }
      return json({ ok: true })
    }

    // ── Saved routes ─────────────────────────────────────────────────
    case 'route.save': {
      const result = await saveMyRoute({
        origin: str(body.from, 80),
        destination: str(body.to, 80),
        carId: id(body.carId) || null,
        carName: str(body.carName, 120) || 'No car chosen',
        batteryPercent: Math.round(num(body.start)),
        distanceKm: Math.round(num(body.km)),
        durationMin: Math.round(num(body.min)),
        stops: Math.round(num(body.stops)),
      })
      if (result.ok) await log('route.save', 'route', result.id, `${who} saved ${str(body.from, 80)} → ${str(body.to, 80)}`)
      return json(result)
    }

    case 'route.remove': {
      const routeId = id(body.sid)
      const result = await removeMyRoute(routeId)
      if (result.ok) await log('route.remove', 'route', routeId, `${who} removed a saved route`)
      return json(result)
    }

    // ── Partner Up: meeting request (no account needed) ─────────────
    case 'meeting.request': {
      const form = new FormData()
      form.set('name', str(body.name, 120))
      form.set('company', str(body.company, 160))
      form.set('email', str(body.email, 254))
      form.set('phone', str(body.phone, 40))
      form.set('note', str(body.note, 2_000))
      const result = await requestMeeting(form)
      if (result.ok) {
        await recordAppEvent({
          userId: user?.id,
          userEmail: user?.email ?? str(body.email, 254),
          type: 'meeting.request',
          targetType: 'meeting',
          summary: `${str(body.name, 120)} (${str(body.company, 160)}) asked for a partner meeting`,
        })
      }
      return json(result)
    }

    // ── List a business: chargers at a venue (account needed) ────────
    //
    // The website's sign-up, in the same three calls: create the listing,
    // upload each charger photo, attach them. A retry sends the id it was
    // given, and registerBusiness updates that draft instead of making a
    // second listing. The listing is pending until the team approves it.
    case 'business.register': {
      const chargers = (Array.isArray(body.chargers) ? body.chargers : []).slice(0, 20).map((raw) => {
        const c = (raw && typeof raw === 'object' ? raw : {}) as Body
        return { connectorType: str(c.connectorType, 40), maxPowerKw: num(c.maxPowerKw), ports: num(c.ports) }
      })
      const result = await registerBusiness({
        businessName: str(body.businessName, 120),
        businessType: str(body.businessType, 40),
        city: str(body.city, 80),
        address: str(body.address, 300),
        phone: str(body.phone, 40),
        website: str(body.website, 300),
        lat: typeof body.lat === 'number' ? body.lat : null,
        lng: typeof body.lng === 'number' ? body.lng : null,
        chargers,
        businessId: id(body.businessId) || undefined,
      })
      // Logged here, when the listing exists: an app that stops after this
      // step (the old short form) still puts the application in the feed.
      if (result.ok && result.businessId) await logListing(result.businessId)
      return json(result)
    }

    case 'business.photo': {
      const businessId = id(body.businessId)
      const file = fileFromDataUrl(str(body.dataUrl, 3_000_000), 'charger')
      if (!businessId || !file) return json({ ok: false, message: 'That photo could not be used. Try another.' })
      const form = new FormData()
      form.set('file', file)
      return json(await uploadChargerPhoto(businessId, form))
    }

    case 'business.chargers': {
      const businessId = id(body.businessId)
      const chargers = (Array.isArray(body.chargers) ? body.chargers : []).slice(0, 20).map((raw) => {
        const c = (raw && typeof raw === 'object' ? raw : {}) as Body
        return {
          connectorType: str(c.connectorType, 40),
          maxPowerKw: num(c.maxPowerKw),
          ports: num(c.ports),
          photo: str(c.photo, 500) || undefined,
          photoLabel: 'charger' as const,
        }
      })
      const result = await saveMyChargers(businessId, chargers)
      if (result.ok) await logListing(businessId)
      return json(result)
    }

    // ── Where am I: a position to a street line and a city ──────────
    //
    // For the listing forms' "Use my current location". The website's own
    // lookup, run here because the address service wants a User-Agent a
    // browser cannot send. A suggestion only: the form shows it to be checked.
    case 'geo.reverse': {
      if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
        return json({ ok: false, message: 'Those coordinates are not a position.' })
      }
      return json(await reverseGeocode(body.lat, body.lng))
    }

    // ── List an EV service: dealer, workshop, installer… (no account) ─
    case 'service.apply': {
      const form = new FormData()
      for (const [key, max] of [['name', 120], ['category', 40], ['city', 80], ['area', 120], ['street', 200], ['description', 1000], ['phone', 40], ['email', 254], ['website', 300]] as const) {
        form.set(key, str(body[key], max))
      }
      form.set('lat', typeof body.lat === 'number' ? String(body.lat) : '')
      form.set('lng', typeof body.lng === 'number' ? String(body.lng) : '')
      const result = await applyToListService(form)
      if (result.ok && result.serviceId) {
        await recordAppEvent({
          userId: user?.id,
          userEmail: user?.email ?? str(body.email, 254),
          type: 'service.apply',
          targetType: 'service',
          targetId: result.serviceId,
          summary: `${user?.name ?? str(body.name, 120)} applied to list “${str(body.name, 120)}” as a service`,
        })
      }
      return json(result)
    }

    // ── Profile photo ────────────────────────────────────────────────
    case 'profile.photo': {
      const file = fileFromDataUrl(str(body.dataUrl, 3_000_000))
      if (!file) return json({ ok: false, message: 'That photo could not be used. Try another.' })
      const form = new FormData()
      form.set('file', file)
      const result = await uploadMyAvatar(form)
      if (result.ok) await log('profile.photo', 'member', user?.id, `${who} changed their profile photo`)
      return json(result)
    }

    case 'profile.photoRemove': {
      const result = await removeMyAvatar()
      if (result.ok) await log('profile.photoRemove', 'member', user?.id, `${who} removed their profile photo`)
      return json(result)
    }

    // ── Delete my account ────────────────────────────────────────────
    /*
      The website's own action, unchanged: identity from the session, the
      account's password to confirm (or, with no password — Google / Apple —
      `confirmText: "DELETE"`), a rate limit, refused for an admin, and
      everything removed in one transaction. The app learns which to ask for
      from session `methods` (`hasPassword`).

      The action also removes the member's activity rows, so the feed keeps
      only an anonymous line: no id, no email, nothing that points back.
    */
    case 'account.delete': {
      if (!user) return json({ ok: false, signedOut: true, message: 'Sign in to delete your account.' })
      const result = await deleteMyAccount({
        password: str(body.password, 1_000) || undefined,
        confirmText: str(body.confirmText, 20) || undefined,
      })
      if (!result.ok) return json(result)
      await recordAppEvent({ type: 'account.delete', targetType: 'member', summary: 'A member deleted their account in the app' })
      return json({ ok: true, signedOut: true })
    }

    default:
      return json({ ok: false, message: 'Unknown request.' }, 400)
  }
}
