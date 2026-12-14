// src/app/api/app/business/route.ts
//
// The business portal for the phone app: GET ?view=<screen> for a screen's
// data, POST { type } for a change. Contract: lib/api/plug_api.dart
// (portalView / portalAction) in the Flutter app, and each screen's file there.
//
// Every read uses the website's own portal loaders (business-queries.ts,
// service-owner-queries.ts) and every change the website's own server action,
// so who may see or do what is decided exactly as on /business — including an
// operator's permissions, checked on every request.
//
// The website's actions record their own activity; the middleware marks
// these requests as the app's, so the feed says "in the app" (site-events.ts).

import { BOOKING_ACTIONS, businessBookings, checkInView, invoice, moveTimes, receipt } from '@/lib/app-portal/business-bookings'
import { businessHome } from '@/lib/app-portal/business-home'
import {
  businessAnalytics,
  businessFaults,
  businessInvite,
  businessPayouts,
  businessPricing,
  businessReviews,
  businessSchedule,
  businessTeam,
  MANAGE_ACTIONS,
} from '@/lib/app-portal/business-manage'
import {
  businessChargers,
  businessProfile,
  discardPhoto,
  lookupAddress,
  saveChargers,
  saveProfile,
  setFree,
  setStatus,
  uploadPhoto,
} from '@/lib/app-portal/business-pages'
import {
  businessApplication,
  businessServiceProfile,
  partnerCharger,
  partnerService,
  partnerUp,
  PUBLIC_ACTIONS,
  SIGNUP_ACTIONS,
} from '@/lib/app-portal/business-signup'
import { denied, notPartner, readBody, signedOut, str } from '@/lib/app-portal/request'
import { BOOKINGS_LIVE, BOOKINGS_OFF_MESSAGE } from '@/lib/bookings-live'
import { FORBIDDEN, json, sameOrigin } from '@/lib/db/app-api'
import { loadOwnerPortal, type OwnerPortal } from '@/lib/db/business-queries'
import { loadServicePortal } from '@/lib/db/service-owner-queries'
import { getCurrentUser } from '@/lib/db/session-actions'
import { can, type PortalNeed } from '@/lib/team-permissions'

export const dynamic = 'force-dynamic'

/**
 * A view or change this server does not have yet. No message on purpose: the
 * app then says "This isn't available on plugpk's server yet".
 */
const NOT_HERE = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })

type Param = (name: string) => string | undefined

/*
  While bookings are off (lib/bookings-live.ts) the website drops Bookings from
  the menu, sends /business/bookings and /business/payouts to Overview, and
  hides the booking analytics and booking-only fees. Here: the menu follows
  portal-pages.ts, and every booking or payout screen and change answers with
  BOOKINGS_OFF_MESSAGE. Analytics and Pricing carry bookingsLive for the app.
*/
const BOOKINGS_OFF = () => json({ ok: false, bookingsOff: true, message: BOOKINGS_OFF_MESSAGE })
const BOOKING_ONLY_VIEWS = new Set(['businessBookings', 'businessPayouts'])
const BOOKING_ONLY_ACTIONS = new Set([...Object.keys(BOOKING_ACTIONS), 'payouts.save', 'payouts.delete'])

/** The charger screens and what each needs (team-permissions.ts PAGE_NEEDS). */
const LISTING_VIEWS: Record<string, { need: PortalNeed; build: (portal: OwnerPortal, param: Param) => object | Promise<object> }> = {
  businessProfile: { need: 'station', build: (portal) => businessProfile(portal.listing) },
  businessChargers: { need: 'chargers', build: (portal) => businessChargers(portal.listing) },
  businessBookings: { need: 'bookings', build: (portal, param) => businessBookings(portal, param('tab')) },
  businessSchedule: { need: 'schedule', build: (portal) => businessSchedule(portal) },
  businessPricing: { need: 'pricing', build: (portal) => businessPricing(portal) },
  businessPayouts: { need: 'payouts', build: (portal) => businessPayouts(portal) },
  businessTeam: { need: 'team', build: (portal) => businessTeam(portal) },
  businessReviews: { need: 'reviews', build: (portal) => businessReviews(portal) },
  businessAnalytics: { need: 'analytics', build: (portal, param) => businessAnalytics(portal, param('days')) },
  // The faults page needs Availability, as /business/faults does (PAGE_NEEDS).
  businessFaults: { need: 'availability', build: (portal) => businessFaults(portal) },
  // Verification and payment are the owner's alone (an OwnerOnly need).
  businessApplication: { need: 'application', build: (portal) => businessApplication(portal) },
}

/**
 * Screens opened from one booking or a check-in code. Not tied to the listing
 * shown: each checks on its own that the account manages that booking.
 */
const BOOKING_VIEWS: Record<string, (param: Param) => Promise<object>> = {
  businessMoveTimes: (param) => moveTimes(param('id') ?? '', param('date') ?? ''),
  businessReceipt: (param) => receipt(param('id') ?? ''),
  businessInvoice: (param) => invoice(param('id') ?? ''),
  businessCheckIn: (param) => checkInView(param('token') ?? ''),
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const view = params.get('view') ?? ''
  const param = (name: string) => str(params.get(name), 200) || undefined

  // Pages that explain themselves before sign-in, as their web pages do: an
  // operator's invite, Partner Up, and the two sign-up forms (signedIn: false).
  if (view === 'businessInvite') return json(await businessInvite(param('token') ?? ''))
  if (view === 'partnerUp') return json(await partnerUp())

  const user = await getCurrentUser()
  if (view === 'partnerCharger') return json(partnerCharger(user))
  if (view === 'partnerService') return json(await partnerService(user))
  if (!user) return signedOut()

  if (view === 'businessServiceProfile') {
    const services = await loadServicePortal(user, param('service') ?? param('listing'))
    return services ? json(businessServiceProfile(services)) : notPartner()
  }

  if (view === 'businessHome') {
    return json(
      await businessHome(user, {
        side: param('side'),
        listing: param('listing'),
        service: param('service'),
        denied: param('denied'),
      }),
    )
  }

  if (!BOOKINGS_LIVE && (BOOKING_VIEWS[view] || BOOKING_ONLY_VIEWS.has(view))) return BOOKINGS_OFF()
  const fromBooking = BOOKING_VIEWS[view]
  if (fromBooking) return json(await fromBooking(param))

  const screen = LISTING_VIEWS[view]
  if (!screen) return NOT_HERE()
  const portal = await loadOwnerPortal(user, param('listing'))
  if (!portal) return notPartner()
  if (!can(portal.access, screen.need)) return denied(screen.need, portal.listing.id)
  return json(await screen.build(portal, param))
}

const ACTIONS: Record<string, (body: Record<string, unknown>, userId: string) => Promise<unknown>> = {
  'businessProfile.address': (body, userId) => lookupAddress(userId, body),
  'businessProfile.save': saveProfile,
  'businessChargers.upload': uploadPhoto,
  'businessChargers.discard': discardPhoto,
  'businessChargers.save': saveChargers,
  'businessDashboard.status': setStatus,
  'businessDashboard.freePorts': setFree,
  ...BOOKING_ACTIONS,
  ...MANAGE_ACTIONS,
  ...SIGNUP_ACTIONS,
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return FORBIDDEN()
  const body = await readBody(request)
  if (!body) return json({ ok: false, message: 'Something went wrong. Please try again.' }, 400)
  const type = str(body.type, 60)

  const user = await getCurrentUser()
  // The meeting request and the location lookup work signed out, as on the website.
  const open = PUBLIC_ACTIONS[type]
  if (open) return json(await open(body, user?.id ?? null))
  if (!user) return signedOut()

  const action = ACTIONS[type]
  if (!action) return NOT_HERE()
  if (!BOOKINGS_LIVE && BOOKING_ONLY_ACTIONS.has(type)) return BOOKINGS_OFF()
  return json(await action(body, user.id))
}
