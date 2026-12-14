// src/lib/app-portal/driver-bookings.ts
import 'server-only'

import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import { describePolicy, driverCancelRefund } from '@/lib/booking-policy'
import {
  AT_CHARGER_STATUSES,
  BOOKING_STATUS_LABEL,
  BALANCE_METHOD_LABEL,
  cancelledLabel,
  formatClock,
  formatDateLabel,
  formatSpan,
  karachiNow,
  minutesBetween,
  PAYOUT_METHOD_LABEL,
  sessionBill,
  slotHasStarted,
  toClock,
  toMinutes,
  type BalanceMethod,
  type PayoutMethod,
} from '@/lib/charger-host'
import { FAULT_CATEGORIES, FAULT_LABEL, FAULT_STATUS_LABEL, STATUS_LABEL, type FaultCategory, type FaultStatus } from '@/lib/charger-status'
import { CLOSURE_LABEL, describeUntil } from '@/lib/closures'
import { CONNECTOR_LABEL } from '@/lib/connector-labels'
import { sweepBookings } from '@/lib/db/booking-sweep'
import { checkInQr } from '@/lib/db/check-in-qr'
import { prisma } from '@/lib/db/client'
import { reportChargerFault } from '@/lib/db/fault-actions'
import { getMyFaults } from '@/lib/db/fault-queries'
import { askAvailability, cancelMyBooking, withdrawRequest } from '@/lib/db/host-actions'
import {
  getInvoiceBooking,
  getMyBookings,
  getMyRequests,
  getPublicHostOffer,
  getPublicStationOffer,
  type DriverBookingView,
  type StationRequestView,
} from '@/lib/db/host-queries'
import { getMapStations, getStationBySlug } from '@/lib/db/queries'
import { formatPkr } from '@/lib/listing-application'
import { liveSource } from '@/lib/live-source'
import { isSampleListing } from '@/lib/sample-listings'
import type { ConnectorType, Station } from '@/lib/types'
import { formatRelativeTime, getConnectorConfig } from '@/lib/utils'

import { id, str, type Body } from './request'

/**
 * A driver's side of bookings in the phone app (lib/screens/booking/driver/*:
 * the station page's booking section, My bookings, Charging history and the
 * invoice), and the changes made there. The booking flow itself — choosing a
 * car, charge, charger and time, and paying — is a separate part of the API.
 *
 * Reads are what station/[slug]/page.tsx, dashboard/bookings,
 * dashboard/history and invoice/[id] show, worked out here as JSON. Every
 * change is the website's own server action: cancelMyBooking,
 * withdrawRequest, reportChargerFault, askAvailability.
 */

type User = { id: string; name: string; email: string }

const clockAt = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-PK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' }).format(new Date(iso)) : ''

/** The app's station id is the Station row's id for a plugpk station, and the business id for a partner listing. */
export async function stationFor(appId: string): Promise<Station | null> {
  if (!appId || appId.length > 120) return null
  const row = await prisma.station.findUnique({ where: { id: appId }, select: { slug: true } })
  // getStationBySlug also takes a partner listing's business id as its slug.
  return getStationBySlug(row?.slug ?? appId)
}

// ─── The station page's booking section (station/[slug]/page.tsx) ───────

export async function stationView(appId: string) {
  const station = await stationFor(appId)
  if (!station) return { ok: false, message: 'That charger could not be found.' }

  const isExample = isSampleListing(station.id)
  const offer = station.businessId ? await getPublicHostOffer(station.businessId) : await getPublicStationOffer(station.id)
  // Off while BOOKINGS_LIVE is false, as on the station page: no Book a slot, no Ask, no advance in the price note.
  const canBook = BOOKINGS_LIVE && Boolean(offer?.settings.bookingEnabled && offer.settings.bookingFee > 0 && offer.accounts.length > 0)
  const closure = station.temporaryClosure
  const pricing = offer?.settings.pricePerKwh ? offer.pricing : null

  return {
    ok: true,
    canBook,
    canAsk: BOOKINGS_LIVE && Boolean(station.businessId && !isExample && !closure),
    bookingsLive: BOOKINGS_LIVE,
    reportable: !isExample,
    closure: closure
      ? {
          title: `${CLOSURE_LABEL[closure.kind]} ${describeUntil(closure.until)}.`,
          body: `${closure.note ? `${closure.note}. ` : ''}The host has closed this station, so it cannot be used or booked for now.`,
        }
      : {},
    chargers: station.connectors.map((connector, index) => {
      const label = CONNECTOR_LABEL[connector.type as ConnectorType] ?? connector.type
      const live = connector.live
      return {
        id: connector.id,
        name: `Charger ${index + 1} · ${label}${connector.maxPowerKw > 0 ? ` · ${connector.maxPowerKw} kW` : ''}`,
        description: getConnectorConfig(connector.type as ConnectorType).description,
        live: live
          ? {
              status: live.status,
              label: STATUS_LABEL[live.status] ?? live.status,
              source: liveSource(live),
              faults:
                live.openFaults > 0
                  ? `${live.openFaults === 1 ? 'A driver reported a problem' : `${live.openFaults} drivers reported problems`}${
                      live.faultAt ? ` · ${formatRelativeTime(live.faultAt)}` : ''
                    }`
                  : null,
            }
          : { status: 'unknown', label: STATUS_LABEL.unknown, source: 'The host has not reported a status recently', faults: null },
      }
    }),
    pricing:
      offer && pricing
        ? {
            perUnit: offer.settings.pricePerKwh!.toLocaleString('en-PK'),
            note: `${station.businessId ? 'Set by the host and paid to them at the charger.' : 'Paid at the charger.'}${
              canBook ? ` A booking advance of PKR ${offer.settings.bookingFee.toLocaleString('en-PK')} is deducted from your bill.` : ''
            }`,
            lines: [
              ...pricing.timePrices.map((window) => ({
                label: `${window.label || 'Time price'} · ${formatClock(window.from)}–${formatClock(window.to)}`,
                value: `PKR ${window.pricePerKwh.toLocaleString('en-PK')} / kWh`,
              })),
              ...(pricing.minimumCharge > 0
                ? [{ label: 'Minimum charge per session', value: `PKR ${pricing.minimumCharge.toLocaleString('en-PK')}` }]
                : []),
              ...(pricing.idleFeePerMinute > 0
                ? [
                    {
                      label: `Staying plugged in after your time, after ${pricing.idleGraceMinutes} min grace`,
                      value: `PKR ${pricing.idleFeePerMinute} / min`,
                    },
                  ]
                : []),
            ],
            next:
              pricing.nextPricePerKwh !== null && pricing.nextPriceFrom
                ? { lead: `From ${formatDateLabel(pricing.nextPriceFrom)}:`, value: `PKR ${pricing.nextPricePerKwh.toLocaleString('en-PK')}`, tail: 'per kWh' }
                : null,
          }
        : null,
    station: { businessId: station.businessId ?? '' },
    today: karachiNow().date,
    venue: station.businessId ? `business:${station.businessId}` : `station:${station.id}`,
    faultCategories: FAULT_CATEGORIES.map((value) => ({ value, label: FAULT_LABEL[value] })),
  }
}

// ─── Partner listings for the app's map (getMapStations) ────────────────

/**
 * Every live partner listing, shaped as the app's bundled stations are
 * (tools/build_app_data.mjs in the app), so the map, search and station page
 * treat them alike. The plugpk stations themselves ship inside the app.
 */
export async function partnerStations() {
  const all = await getMapStations()
  return {
    ok: true,
    stations: all
      .filter((station) => station.businessId)
      .map((station) => ({
        id: station.id,
        slug: station.slug,
        name: station.name,
        description: station.description ?? null,
        street: station.address.street ?? null,
        area: station.address.area ?? null,
        city: station.address.city,
        lat: station.coordinates.lat,
        lng: station.coordinates.lng,
        amenities: station.amenities,
        hours: station.operatingHours,
        photos: station.photos,
        network: station.network,
        phone: station.phone ?? null,
        venueType: station.venueType ?? null,
        status: station.status,
        rating: station.reviewCount > 0 ? station.rating : null,
        bookable: BOOKINGS_LIVE && station.bookable === true,
        pricePerKwh: station.pricePerKwh ?? null,
        connectors: station.connectors.map((connector) => ({
          id: connector.id,
          type: connector.type,
          kw: connector.maxPowerKw,
          ports: Math.round(connector.ports),
          cars: [],
        })),
        reviews: [],
      })),
  }
}

// ─── My bookings (dashboard/bookings) ────────────────────────────────────

const TONE: Record<string, string> = {
  active: 'ok',
  pending: 'warn',
  confirmed: 'ok',
  'checked-in': 'ok',
  charging: 'volt',
  declined: 'bad',
  cancelled: 'plain',
  completed: 'ok',
  'no-show': 'bad',
}

const REQUEST_STATE: Record<StationRequestView['status'], { label: string; tone: string }> = {
  open: { label: 'Waiting for the station', tone: 'warn' },
  accepted: { label: 'Accepted', tone: 'ok' },
  declined: { label: 'Declined', tone: 'bad' },
  answered: { label: 'Answered', tone: 'plain' },
  withdrawn: { label: 'Withdrawn', tone: 'plain' },
}

/** BookingChange's "Waiting for the station: …". */
function changeSummary(request: StationRequestView, booking: DriverBookingView): string {
  if (request.kind === 'extend') {
    const extra = request.extraMinutes ?? 0
    return `More time, until ${formatClock(toClock(toMinutes(booking.endTime) + extra))} (+${formatSpan(extra)})`
  }
  return `Move to ${formatDateLabel(request.date)}, ${formatClock(request.startTime)}${
    request.chargerId && request.chargerId !== booking.chargerId ? ' on another charger' : ''
  }`
}

/** MyBookingCancel's question. */
function cancelText(booking: DriverBookingView): string {
  const { refund } = driverCancelRefund({
    status: booking.status,
    fee: booking.fee,
    policy: booking.policy,
    date: booking.date,
    startTime: booking.startTime,
  })
  const head =
    refund >= booking.fee
      ? `You get your whole ${formatPkr(booking.fee)} advance back.`
      : refund > 0
        ? `It is past the free-cancellation time, so you get ${formatPkr(refund)} of your ${formatPkr(booking.fee)} advance back.`
        : `It is past the free-cancellation time, so the host keeps your ${formatPkr(booking.fee)} advance.`
  return `${head}${refund > 0 ? ' The host sends the refund to you and marks it sent here.' : ''}`
}

function bookingCard(booking: DriverBookingView, active: boolean, openRequest: StationRequestView | null) {
  const status = booking.status
  const cancelled = status === 'cancelled' || status === 'declined'
  const when = `${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}`
  const carLine =
    booking.fromPct !== null && booking.toPct !== null
      ? `${booking.vehicle ? `${booking.vehicle} · ` : ''}${booking.fromPct}% → ${booking.toPct}%${booking.energyKwh ? ` · ~${booking.energyKwh} kWh` : ''}`
      : booking.durationMinutes
        ? `${booking.vehicle ? `${booking.vehicle} · ` : ''}Booked by time · ${formatSpan(booking.durationMinutes)}`
        : null
  // BookingChange: while the booking is ahead or running.
  const changeable =
    (status === 'pending' || status === 'confirmed' || AT_CHARGER_STATUSES.includes(status)) && !slotHasStarted(booking.date, booking.endTime)

  return {
    id: booking.id,
    listingName: booking.listingName,
    listingHref: booking.listingHref,
    // The app's own station id: the Station row's id, or the partner listing's business id.
    stationId: booking.stationId ?? booking.businessId ?? null,
    listingCity: booking.listingCity,
    statusLabel: cancelled ? cancelledLabel(status, booking.cancelledBy, 'driver') : BOOKING_STATUS_LABEL[status],
    tone: TONE[status] ?? 'plain',
    when: `${formatDateLabel(booking.date)} · ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}`,
    charger: booking.chargerLabel,
    carLine,
    advance: {
      lead: `Advance ${formatPkr(booking.fee)} · ref`,
      reference: booking.reference,
      tail: booking.pricePerKwh ? ` · ${formatPkr(booking.pricePerKwh)}/unit, advance deducted from the bill` : '',
    },
    hostNote: cancelled && booking.hostNote ? { byHost: booking.cancelledBy !== 'system', text: booking.hostNote } : null,
    pendingText:
      status === 'pending' && active
        ? `The slot is held while the host checks your advance${
            booking.confirmBy ? `. If they have not confirmed by ${clockAt(booking.confirmBy)}, it is cancelled and your advance refunded in full.` : '.'
          }`
        : null,
    checkIn: status === 'confirmed' && active ? { when } : null,
    moved: booking.rescheduledFrom
      ? `from ${formatDateLabel(booking.rescheduledFrom.slice(0, 10))}, ${formatClock(booking.rescheduledFrom.slice(11, 16))}.`
      : null,
    checkedIn: status === 'checked-in' || status === 'active' ? `Checked in at ${clockAt(booking.arrivedAt)}. The host starts your charge.` : null,
    charging:
      status === 'charging'
        ? `since ${clockAt(booking.chargingStartedAt)}. Your bill is the units the charger delivers${
            booking.pricePerKwh ? ` at ${formatPkr(booking.pricePerKwh)} each` : ''
          }, less your advance.`
        : null,
    refund:
      (booking.refundDue ?? 0) > 0
        ? booking.refundSentAt
          ? { sent: true, text: `Refund of ${formatPkr(booking.refundDue ?? 0)} sent · ref`, reference: booking.refundReference }
          : { sent: false, text: `Refund due: ${formatPkr(booking.refundDue ?? 0)}. The host sends it to the account you paid from and marks it here.` }
        : null,
    policy: booking.policy && active && (status === 'pending' || status === 'confirmed') ? describePolicy(booking.policy) : null,
    completed:
      status === 'completed'
        ? {
            text: `Charged ${booking.deliveredKwh} kWh${booking.amountCharged !== null ? ` · ${formatPkr(booking.amountCharged)}` : ''}`,
            invoice: `Invoice ${booking.invoiceNo ?? ''}`.trim(),
          }
        : null,
    noShow:
      status === 'no-show'
        ? booking.policy
          ? 'No check-in by the end of the grace period, so this booking became a no-show.'
          : 'The host marked this booking as a no-show.'
        : null,
    change: ['pending', 'confirmed', 'checked-in', 'charging', 'active'].includes(status)
      ? {
          pending: openRequest ? { id: openRequest.id, summary: changeSummary(openRequest, booking) } : null,
          canAsk: changeable && !openRequest,
        }
      : null,
    cancel: active && (status === 'pending' || status === 'confirmed') ? { text: cancelText(booking) } : null,
  }
}

export async function myBookings(user: User) {
  // Lapsed requests and no-shows are settled before anything is shown.
  await sweepBookings()
  const [bookings, requests] = await Promise.all([getMyBookings(user.id), getMyRequests(user.id)])
  const openRequest = (bookingId: string) => requests.find((request) => request.status === 'open' && request.booking?.id === bookingId) ?? null
  const today = karachiNow().date
  const upcoming = bookings
    .filter(
      (booking) =>
        booking.status === 'checked-in' ||
        booking.status === 'charging' ||
        booking.status === 'active' ||
        ((booking.status === 'pending' || booking.status === 'confirmed') && booking.date >= today && !slotHasStarted(booking.date, booking.endTime)),
    )
    .reverse()
  const earlier = bookings.filter((booking) => !upcoming.includes(booking))

  return {
    ok: true,
    subtitle: upcoming.length > 0 ? `${upcoming.length} upcoming` : 'Charging slots you have booked',
    empty:
      bookings.length === 0
        ? {
            title: 'No bookings yet.',
            body: 'Partner chargers that take bookings show a “Book a slot” section on their page.',
            cta: 'Find a charger',
          }
        : null,
    upcoming: upcoming.map((booking) => bookingCard(booking, true, openRequest(booking.id))),
    requests: requests.map((request) => ({
      lead: request.kind === 'extend' ? `${request.extraMinutes ?? ''} more minutes on ` : request.kind === 'slot-change' ? 'Change to ' : 'Is a charger free on ',
      when: `${formatDateLabel(request.date)}, ${formatClock(request.startTime)}`,
      listingName: request.listingName,
      state: REQUEST_STATE[request.status].label,
      tone: REQUEST_STATE[request.status].tone,
      note: request.note || null,
      reply: request.reply ? { who: request.answeredByName ?? 'The station', text: request.reply } : null,
    })),
    earlier: earlier.map((booking) => bookingCard(booking, false, openRequest(booking.id))),
  }
}

/** `checkInQr`: the driver's own QR as SVG text (lib/db/check-in-qr.ts). */
export async function checkInQrView(user: User, bookingId: string, request: Request) {
  const result = await checkInQr(bookingId, user.id, request)
  return result.ok ? { ok: true, svg: result.svg } : { ok: false, message: result.message }
}

// ─── Charging history (dashboard/history) ────────────────────────────────

const FAULT_TONE: Record<FaultStatus, string> = { open: 'warn', acknowledged: 'warn', resolved: 'ok', dismissed: 'plain' }

export async function bookingHistory(user: User) {
  const [bookings, faults] = await Promise.all([getMyBookings(user.id), getMyFaults(user.id)])
  const sessions = bookings.filter((booking) => booking.status === 'completed')
  const totalKwh = Math.round(sessions.reduce((sum, session) => sum + (session.deliveredKwh ?? 0), 0) * 10) / 10
  const totalSpent = sessions.reduce((sum, session) => sum + (session.amountCharged ?? 0), 0)
  const totalMinutes = sessions.reduce(
    (sum, session) => sum + Math.max(0, minutesBetween(session.sessionStart ?? session.startTime, session.sessionEnd ?? session.endTime)),
    0,
  )
  const perUnit = totalKwh > 0 ? Math.round(totalSpent / totalKwh) : null

  return {
    ok: true,
    subtitle: sessions.length > 0 ? `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${totalKwh} kWh` : 'Sessions you have charged',
    empty:
      sessions.length === 0
        ? {
            title: 'No charging sessions yet.',
            body: 'When you charge at a booked slot, the host records the session and it appears here with its invoice.',
            cta: 'See my bookings',
          }
        : null,
    totals:
      sessions.length > 0
        ? {
            items: [
              { label: 'Sessions', value: String(sessions.length) },
              { label: 'Energy', value: `${totalKwh} kWh` },
              { label: 'Spent', value: formatPkr(totalSpent) },
              { label: 'Average', value: perUnit ? `${formatPkr(perUnit)}/kWh` : '—' },
            ],
            note: `Time on chargers: ${formatSpan(totalMinutes)}. Figures are what each host recorded from their charger.`,
          }
        : null,
    sessions: sessions.map((session) => {
      const start = session.sessionStart ?? session.startTime
      const end = session.sessionEnd ?? session.endTime
      return {
        id: session.id,
        listingName: session.listingName,
        listingHref: session.listingHref,
        stationId: session.stationId ?? session.businessId ?? null,
        sub: `${session.listingCity ? `${session.listingCity} · ` : ''}${session.chargerLabel}`,
        facts: [
          { label: 'When', value: `${formatDateLabel(session.date)}, ${formatClock(start)} – ${formatClock(end)}` },
          { label: 'Duration', value: formatSpan(Math.max(0, minutesBetween(start, end))) },
          { label: 'Energy', value: `${session.deliveredKwh ?? '—'} kWh` },
          { label: 'Cost', value: session.amountCharged !== null ? formatPkr(session.amountCharged) : '—' },
        ],
        invoiceNo: session.invoiceNo ? `Invoice ${session.invoiceNo}` : null,
      }
    }),
    faults: faults.map((fault) => ({
      listingName: fault.listingName,
      listingHref: fault.listingHref,
      sub: `${fault.chargerLabel} · ${formatRelativeTime(fault.createdAt)}`,
      state: FAULT_STATUS_LABEL[fault.status],
      tone: FAULT_TONE[fault.status],
      category: FAULT_LABEL[fault.category as FaultCategory] ?? fault.category,
      note: fault.note || null,
      hostNote: fault.hostNote || null,
    })),
  }
}

// ─── The driver's invoice (invoice/[id]/page.tsx) ────────────────────────

const issued = (date: Date) =>
  new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' }).format(date)

export async function driverInvoice(user: User, bookingId: string) {
  const booking = bookingId ? await getInvoiceBooking(bookingId) : null
  // Only the driver's own, and only a recorded session: anything else is "not found".
  if (!booking || booking.userId !== user.id || booking.status !== 'completed' || booking.amountCharged === null || !booking.invoiceNo) {
    return { ok: false, message: 'That invoice could not be found.' }
  }
  const start = booking.sessionStart ?? booking.startTime
  const end = booking.sessionEnd ?? booking.endTime
  const bill = sessionBill({ amountCharged: booking.amountCharged, fee: booking.fee })
  const rate = booking.pricePerKwh
  const site = booking.station
    ? {
        name: booking.station.name,
        lines: [[booking.station.street, booking.station.area].filter(Boolean).join(', '), booking.station.city].filter(Boolean),
        phone: booking.station.phone ?? null,
        host: booking.station.network ? `${booking.station.network} · booked through plugpk` : 'Booked through plugpk',
      }
    : {
        name: booking.business?.businessName ?? 'Partner charger',
        lines: [booking.business?.address, booking.business?.city].filter((line): line is string => Boolean(line)),
        phone: booking.business?.phone ?? null,
        host: 'Hosted by a plugpk partner',
      }
  return {
    ok: true,
    invoiceNo: booking.invoiceNo,
    issued: `Issued ${booking.completedAt ? issued(booking.completedAt) : formatDateLabel(booking.date)}`,
    billedTo: { name: booking.user.name, email: booking.user.email, vehicle: booking.vehicle ?? null },
    site,
    session: {
      charger: booking.chargerLabel,
      when: `${formatDateLabel(booking.date)}, ${formatClock(start)} – ${formatClock(end)}`,
      duration: formatSpan(Math.max(0, minutesBetween(start, end))),
      energy: `${booking.deliveredKwh} kWh`,
    },
    lines: [
      { label: rate ? `Energy · ${booking.deliveredKwh} kWh × ${formatPkr(rate)}` : 'Energy charge', value: formatPkr(bill.total) },
      {
        label: `Advance paid${booking.payMethod ? ` (${PAYOUT_METHOD_LABEL[booking.payMethod as PayoutMethod] ?? booking.payMethod})` : ''}`,
        value: `− ${formatPkr(bill.advance)}`,
      },
    ],
    total: { label: bill.refund > 0 ? 'Due back to you' : 'Balance paid', value: formatPkr(bill.refund > 0 ? bill.refund : bill.balance) },
    settled:
      bill.balance > 0 && booking.balancePaidVia
        ? `Paid by ${BALANCE_METHOD_LABEL[booking.balancePaidVia as BalanceMethod].toLowerCase()}`
        : bill.balance === 0 && bill.refund === 0
          ? 'Covered in full by the advance'
          : null,
    footer: [
      `Booking reference ${booking.reference} · booked ${formatDateLabel(booking.createdAt.toISOString().slice(0, 10))}.`,
      'Times are Pakistan time. The energy is what the charger delivered, as recorded by the host after the session; the price is the one the booking was made at. Questions about this invoice go to the charging site first.',
    ],
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

/** Changes that answer for themselves when signed out: asking a station is one. */
export const DRIVER_PUBLIC_ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  // askAvailability says "Sign in to ask the station." itself; the app offers Sign in on those words.
  'availability.ask': (body) => askAvailability(id(body.businessId), str(body.date, 10), str(body.time, 5), str(body.note, 300) || undefined),
}

export const DRIVER_ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  'request.withdraw': (body) => withdrawRequest(id(body.request)),
  'booking.cancel': (body) => cancelMyBooking(id(body.booking)),
  'fault.report': (body) =>
    reportChargerFault({
      venue: str(body.venue, 140),
      chargerId: str(body.chargerId, 140),
      category: str(body.category, 40) as FaultCategory,
      note: str(body.note, 500) || undefined,
    }),
}
