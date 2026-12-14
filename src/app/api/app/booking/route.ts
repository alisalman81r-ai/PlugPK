// src/app/api/app/booking/route.ts
//
// A driver's bookings for the phone app: GET ?view=<screen> for a screen's
// data, POST { type } for a change. Contract: lib/api/plug_api.dart
// (portalView / portalAction with 'booking') and lib/screens/booking/driver/*
// in the Flutter app.
//
// The station view and the partner list are public, as the station page and
// the map are; the rest is the signed-in driver's own. Every change goes
// through the website's own server action, which checks the booking or
// listing itself.

import {
  bookingHistory,
  checkInQrView,
  DRIVER_ACTIONS,
  DRIVER_PUBLIC_ACTIONS,
  driverInvoice,
  myBookings,
  partnerStations,
  stationView,
} from '@/lib/app-portal/driver-bookings'
import { BOOK_ACTIONS, bookPlan, bookView, changeOptions } from '@/lib/app-portal/driver-book'
import { readBody, str } from '@/lib/app-portal/request'
import { BOOKINGS_LIVE, BOOKINGS_OFF_MESSAGE } from '@/lib/bookings-live'
import { FORBIDDEN, json, sameOrigin } from '@/lib/db/app-api'
import { getCurrentUser } from '@/lib/db/session-actions'

export const dynamic = 'force-dynamic'

/** A view or change this server does not have yet: the app says "not available yet". */
const NOT_HERE = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })

/*
  While bookings are off (lib/bookings-live.ts) the website hides My bookings and
  Charging history and refuses new bookings, moves and questions. The app is
  told the same, in words: every booking screen and change below answers with
  BOOKINGS_OFF_MESSAGE. The station view and the partner list stay open (they
  say canBook / bookable false), and so does reporting a fault.
*/
const BOOKINGS_OFF = () => json({ ok: false, bookingsOff: true, message: BOOKINGS_OFF_MESSAGE })
const SIGNED_IN_VIEWS = new Set(['myBookings', 'checkInQr', 'bookingHistory', 'invoice', 'changeOptions'])
const OPEN_WHILE_OFF = new Set(['fault.report'])

const signedOut = () => json({ ok: false, signedOut: true, message: 'Sign in to see your bookings.' }, 401)

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const view = params.get('view') ?? ''
  const param = (name: string) => str(params.get(name), 140)

  if (view === 'station') return json(await stationView(param('id')))
  if (view === 'partners') return json(await partnerStations())
  // The booking steps are open until paying, as the station page's panel is.
  if (view === 'book') return json(await bookView(param('id')))
  if (view === 'bookPlan') {
    if (!BOOKINGS_LIVE) return BOOKINGS_OFF()
    return json(
      await bookPlan({
        venue: param('venue'),
        car: param('car'),
        battery: param('battery'),
        mode: param('mode'),
        from: param('from'),
        to: param('to'),
        minutes: param('minutes'),
        date: param('date'),
        charger: param('charger'),
        start: param('start'),
      }),
    )
  }

  if (!BOOKINGS_LIVE && SIGNED_IN_VIEWS.has(view)) return BOOKINGS_OFF()
  const user = await getCurrentUser()
  if (!user) return signedOut()

  switch (view) {
    case 'myBookings':
      return json(await myBookings(user))
    case 'checkInQr':
      return json(await checkInQrView(user, param('booking'), request))
    case 'bookingHistory':
      return json(await bookingHistory(user))
    case 'invoice':
      return json(await driverInvoice(user, param('id')))
    case 'changeOptions':
      return json(await changeOptions(user.id, param('booking'), param('date'), param('charger')))
    default:
      return NOT_HERE()
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return FORBIDDEN()
  const body = await readBody(request)
  if (!body) return json({ ok: false, message: 'Something went wrong. Please try again.' }, 400)
  const type = str(body.type, 60)

  if (!BOOKINGS_LIVE && !OPEN_WHILE_OFF.has(type) && (DRIVER_PUBLIC_ACTIONS[type] || DRIVER_ACTIONS[type] || BOOK_ACTIONS[type])) {
    return BOOKINGS_OFF()
  }

  const open = DRIVER_PUBLIC_ACTIONS[type]
  if (open) return json(await open(body))

  const user = await getCurrentUser()
  if (!user) {
    return json(
      { ok: false, signedOut: true, message: type === 'booking.create' ? 'Sign in to book a slot.' : 'Sign in to manage your bookings.' },
      401,
    )
  }
  const action = DRIVER_ACTIONS[type] ?? BOOK_ACTIONS[type]
  if (!action) return NOT_HERE()
  return json(await action(body))
}
