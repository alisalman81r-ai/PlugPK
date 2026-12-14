// src/lib/app-portal/driver-book.ts
import 'server-only'

import { describePolicy } from '@/lib/booking-policy'
import { BOOKINGS_LIVE, BOOKINGS_OFF_MESSAGE } from '@/lib/bookings-live'
import {
  bookableDates,
  EXTEND_OPTIONS,
  formatClock,
  formatDateLabel,
  formatSpan,
  HANDOVER_MINUTES,
  minutesBetween,
  PAYOUT_METHOD_LABEL,
  planCharge,
  planTimedCharge,
  slotHasStarted,
  TIMED_OPTIONS,
  toClock,
  toMinutes,
  type BookingCar,
  type ChargePlan,
} from '@/lib/charger-host'
import { STATUS_LABEL } from '@/lib/charger-status'
import { parseVenue } from '@/lib/db/booking-core'
import { getVenuePolicy } from '@/lib/db/booking-policy-store'
import { prisma } from '@/lib/db/client'
import { createBooking, getAvailability, requestExtension, requestSlotChange, type BookableCharger } from '@/lib/db/host-actions'
import { getBookingCars, getPublicHostOffer, getPublicStationOffer } from '@/lib/db/host-queries'
import { formatPkr } from '@/lib/listing-application'
import { billFor, priceAt } from '@/lib/pricing'
import { isSampleListing } from '@/lib/sample-listings'

import { stationFor } from './driver-bookings'
import { id, num, str, type Body } from './request'

/**
 * Booking a slot from the phone app (lib/screens/booking/driver/book.dart),
 * and asking to move or extend a booking (my_bookings.dart's change sheet).
 *
 * The website's BookingPanel and BookingChange work out the plan in the
 * browser: the car's charge on each charger, the quickest usable one, and the
 * free start times from getAvailability. The app asks the server instead, so
 * `bookPlan` runs the same steps here with the same functions (planCharge,
 * planTimedCharge, getAvailability, priceAt, billFor) and the same words.
 * Booking itself is the website's createBooking; the change requests are
 * requestSlotChange and requestExtension.
 */

const CUSTOM = '__custom__'

/** The live offer behind a venue: a partner's own terms, or the plugpk team's for a station. */
async function offerFor(venueRef: string) {
  const venue = parseVenue(venueRef)
  if (!venue) return null
  return venue.kind === 'business' ? getPublicHostOffer(venue.id) : getPublicStationOffer(venue.id)
}

const canBookWith = (offer: Awaited<ReturnType<typeof offerFor>>) =>
  Boolean(offer?.settings.bookingEnabled && offer.settings.bookingFee > 0 && offer.accounts.length > 0)

const dayLabel = (day: string, first: string) => (day === first ? 'Today' : formatDateLabel(day))

// ─── The booking screen (BookingPanel's props) ───────────────────────────

export async function bookView(appId: string) {
  // Bookings are off for now (lib/bookings-live.ts): the app's NoBookingHere, with the reason.
  if (!BOOKINGS_LIVE) return { ok: true, bookable: false, title: BOOKINGS_OFF_MESSAGE, body: 'You can still drive here and charge on arrival.' }
  const station = await stationFor(appId)
  if (!station) return { ok: false, message: 'That charger could not be found.' }
  const isExample = isSampleListing(station.id)
  const venue = station.businessId ? `business:${station.businessId}` : `station:${station.id}`
  const offer = await offerFor(venue)
  if (!offer || !canBookWith(offer)) {
    // NoBookingHere on the station page.
    return {
      ok: true,
      bookable: false,
      title: isExample ? 'This is a sample listing, so it cannot be booked.' : 'This station does not take bookings yet.',
      body: isExample ? 'It shows how a listing works and is not a real site.' : 'You can still drive here and charge on arrival.',
    }
  }

  const { settings, accounts } = offer
  // Same day only, for every listing, whatever an older daysAhead row holds (as the station page).
  const dates = bookableDates()
  const [availability, cars, policy, qrs] = await Promise.all([
    getAvailability(venue, dates[0] ?? ''),
    getBookingCars().catch(() => [] as BookingCar[]),
    getVenuePolicy(station.businessId ? { kind: 'business', id: station.businessId } : { kind: 'station', id: station.id }).catch(() => null),
    // A partner's payment QR, shown while booking as the station page shows it.
    prisma.payoutAccount.findMany({
      where: { id: { in: accounts.filter((account) => account.hasQr).map((account) => account.id) } },
      select: { id: true, qrMime: true, qrBytes: true },
    }),
  ])
  const qrById = new Map(
    qrs.filter((row) => row.qrMime && row.qrBytes).map((row) => [row.id, `data:${row.qrMime};base64,${Buffer.from(row.qrBytes!).toString('base64')}`]),
  )
  const fee = formatPkr(settings.bookingFee)

  return {
    ok: true,
    bookable: true,
    listingMessage: availability.ok ? null : (availability.message ?? 'This listing is not taking bookings.'),
    listingName: station.name,
    venue,
    cars: cars.map((car) => ({ slug: car.slug, label: `${car.name} · ${car.batteryKwh} kWh`, name: car.name })),
    dates: dates.map((day) => ({ date: day, label: dayLabel(day, dates[0]!) })),
    accounts: accounts.map((account) => ({
      id: account.id,
      title: account.method === 'bank' ? (account.provider ?? PAYOUT_METHOD_LABEL.bank) : PAYOUT_METHOD_LABEL[account.method],
      accountTitle: account.accountTitle,
      accountNumber: account.accountNumber,
      iban: account.iban || null,
      qr: qrById.get(account.id) ?? null,
    })),
    fee,
    intro: `Tell us your car and how much charge you need (or how long) — we work out the time and show the slots that are free. A ${fee} advance holds it, deducted from your bill${
      settings.pricePerKwh ? ` at ${formatPkr(settings.pricePerKwh)} per unit` : ''
    }.`,
    timed: TIMED_OPTIONS.map((minutes) => ({ minutes, label: formatSpan(minutes) })),
    timedNote: `The charger is held for exactly this long, ${HANDOVER_MINUTES} minutes of it to plug in and move off.`,
    payTitle: `Pay the ${fee} advance and book`,
    policy: policy ? describePolicy(policy) : null,
  }
}

// ─── The plan for one choice of car, charge, charger, day and start ─────

export interface PlanQuery {
  venue: string
  car: string
  battery: string
  mode: string
  from: string
  to: string
  minutes: string
  date: string
  charger: string
  start: string
}

export async function bookPlan(query: PlanQuery) {
  if (!BOOKINGS_LIVE) return { ok: false, message: BOOKINGS_OFF_MESSAGE }
  const offer = await offerFor(query.venue)
  if (!offer || !canBookWith(offer)) return { ok: false, message: 'This listing is not taking bookings.' }
  const { settings, pricing } = offer
  const dates = bookableDates()
  const date = dates.includes(query.date) ? query.date : (dates[0] ?? '')
  const timed = query.mode === 'time'
  const fromPct = Number(query.from) || 0
  const toPct = Number(query.to) || 0
  const timedMinutes = Number(query.minutes) || 60

  const availability = await getAvailability(query.venue, date)
  if (!availability.ok) return { ok: false, message: availability.message ?? 'This listing is not taking bookings.' }

  const cars = await getBookingCars().catch(() => [] as BookingCar[])
  const custom = query.car === CUSTOM
  const car = custom ? null : cars.find((item) => item.slug === query.car)
  const battery = custom ? Number(query.battery) : (car?.batteryKwh ?? null)
  const carReady = custom ? Number.isFinite(battery) && (battery as number) >= 5 && (battery as number) <= 250 : Boolean(car)

  const planFor = (charger: BookableCharger): ChargePlan | null => {
    if (!carReady) return null
    const shared = { batteryKwh: battery, acKw: car?.acKw ?? null, dcKw: car?.dcKw ?? null, connectorType: charger.connectorType, chargerKw: charger.maxPowerKw }
    return timed ? planTimedCharge({ ...shared, minutes: timedMinutes }) : planCharge({ ...shared, fromPct, toPct })
  }

  // The driver's charger when it can take this charge; otherwise the quickest that can.
  const usable = availability.chargers.filter((charger) => charger.bookable && planFor(charger)?.ok)
  const charger =
    usable.find((item) => item.id === query.charger) ??
    usable
      .map((item) => ({ item, plan: planFor(item) }))
      .sort((a, b) => (a.plan?.ok ? a.plan.minutes : 1e9) - (b.plan?.ok ? b.plan.minutes : 1e9))[0]?.item
  const plan = charger ? planFor(charger) : null
  const minutes = plan?.ok ? plan.minutes : null

  const starts = charger && minutes ? await getAvailability(query.venue, date, { chargerId: charger.id, minutes }) : null
  const options = starts?.ok ? starts.starts : []
  const chosen = options.find((option) => option.start === query.start)
  const slotPrice = priceAt(settings.pricePerKwh, pricing, date, chosen?.start || '12:00')
  const cost = plan?.ok ? billFor(plan.gridKwh, slotPrice, pricing) : null
  const when = chosen ? `${formatDateLabel(date)}, ${formatClock(chosen.start)} – ${formatClock(chosen.end)}` : ''

  return {
    ok: true,
    charger: charger?.id ?? '',
    start: chosen?.start ?? '',
    minutes,
    chargers: availability.chargers.map((item) => {
      const itemPlan = planFor(item)
      return {
        id: item.id,
        label: item.label,
        ports: `${item.ports} port${item.ports === 1 ? '' : 's'}`,
        bookable: item.bookable,
        usable: Boolean(item.bookable && itemPlan?.ok),
        time: item.bookable && itemPlan?.ok ? formatSpan(itemPlan.minutes) : null,
        problem: item.bookable && itemPlan && !itemPlan.ok ? itemPlan.message : null,
        live: item.live.status !== 'unknown' ? { status: item.live.status, label: STATUS_LABEL[item.live.status] ?? item.live.status } : null,
      }
    }),
    plan: plan?.ok
      ? {
          items: [
            { icon: 'bolt', label: 'Charging', value: `~${formatSpan(Math.max(1, plan.chargeMinutes))}` },
            { icon: 'clock', label: 'Booking holds', value: formatSpan(plan.minutes) },
            { icon: 'batteryBolt', label: timed ? 'Adds up to' : 'Adds', value: `~${plan.energyKwh} kWh` },
            { icon: 'calendar', label: timed ? 'Bill up to' : 'Approx. bill', value: cost ? formatPkr(cost) : '—' },
          ],
          note: timed
            ? `At most, at ${plan.powerKw} kW the whole time. Cars slow down as they fill, so most add less — you pay for what the charger delivers.`
            : `Estimated for ${plan.mode === 'dc' ? 'DC fast' : 'AC'} charging at up to ${plan.powerKw} kW, plus ${HANDOVER_MINUTES} minutes to plug in and move off.`,
        }
      : null,
    starts: options.map((option) => ({
      start: option.start,
      label: `${formatClock(option.start)} – ${formatClock(option.end)}`,
      ports: charger && charger.ports > 1 ? `${option.portsLeft} of ${charger.ports} ports free` : null,
    })),
    noStarts:
      minutes && starts && options.length === 0
        ? `No free ${formatSpan(minutes)} window on ${formatDateLabel(date)}. Try another day, ${timed ? 'a shorter time' : 'a lower target'}, or another charger.`
        : null,
    stepTitle: timed ? 'How long you need' : 'How much charge',
    when,
    doneWhen: when,
    signInText: chosen ? `Sign in to book ${formatClock(chosen.start)} – ${formatClock(chosen.end)} on ${formatDateLabel(date)}.` : 'Sign in to book.',
    bookLabel: '',
  }
}

// ─── Asking to move or extend a booking (BookingChange's dialog) ─────────

export async function changeOptions(userId: string, bookingId: string, wantedDate: string, wantedCharger: string) {
  const booking = bookingId
    ? await prisma.chargerBooking.findUnique({
        where: { id: bookingId },
        select: { id: true, userId: true, businessId: true, stationId: true, chargerId: true, date: true, startTime: true, endTime: true },
      })
    : null
  if (!booking || booking.userId !== userId) return { ok: false, message: 'That booking was not found.' }

  const started = slotHasStarted(booking.date, booking.startTime)
  const venue = booking.stationId ? `station:${booking.stationId}` : `business:${booking.businessId}`
  const length = minutesBetween(booking.startTime, booking.endTime)
  const dates = bookableDates()
  const date = dates.includes(wantedDate) ? wantedDate : booking.date
  const listing = await getAvailability(venue, dates[0] ?? booking.date)
  const chargers = listing.ok ? listing.chargers : []
  const chargerId = chargers.some((item) => item.id === wantedCharger) ? wantedCharger : booking.chargerId
  const free = await getAvailability(venue, date, { chargerId, minutes: length, excludeBookingId: booking.id })
  // Its own current time is not a change.
  const starts = (free.ok ? free.starts : []).filter(
    (option) => !(date === booking.date && chargerId === booking.chargerId && option.start === booking.startTime),
  )

  return {
    ok: true,
    date,
    charger: chargerId,
    started,
    description: `Now: ${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}. The host approves or declines; your booking stays as it is until they do.`,
    dates: dates.map((day) => ({ date: day, label: dayLabel(day, dates[0]!) })),
    chargers: chargers.map((item) => ({ id: item.id, label: item.label })),
    startTitle: `New start (${formatSpan(length)}, same as now)`,
    starts: starts.map((option) => ({ start: option.start, label: `${formatClock(option.start)} – ${formatClock(option.end)}` })),
    noStarts: `No free ${formatSpan(length)} window that day. Try another day or charger.`,
    extend: EXTEND_OPTIONS.map((minutes) => ({
      minutes,
      label: `+${formatSpan(minutes)}`,
      until: `Until ${formatClock(toClock(toMinutes(booking.endTime) + minutes))}, if the charger is free and the site is still open.`,
    })),
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

/** The payment receipt as a data URL: an image (any the store can read) or a PDF, up to 4 MB. */
function receiptFile(dataUrl: string, name: string): File | null {
  const match = /^data:(image\/[a-z0-9.+-]+|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return null
  const bytes = Buffer.from(match[2]!, 'base64')
  if (bytes.length === 0 || bytes.length > 4 * 1024 * 1024) return null
  return new File([bytes], name || 'receipt', { type: match[1] })
}

/** `booking.create`: BookingPanel's form, as it posts it to createBooking. */
async function book(body: Body) {
  const fields = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Body
  const form = new FormData()
  for (const [key, max] of [
    ['venue', 140],
    ['chargerId', 140],
    ['date', 10],
    ['start', 5],
    ['mode', 10],
    ['minutes', 5],
    ['fromPct', 3],
    ['toPct', 3],
    ['batteryKwh', 6],
    ['carName', 80],
    ['carSlug', 120],
    ['payoutAccountId', 100],
    ['payerName', 120],
    ['reference', 60],
  ] as const) {
    if (fields[key] !== undefined && fields[key] !== null) form.set(key, str(fields[key], max))
  }
  const file = receiptFile(str(body.receipt, 6_000_000), str(body.fileName, 100))
  if (!file) return { ok: false, message: 'Upload your payment receipt: an image or a PDF up to 4 MB.' }
  form.set('file', file)
  return createBooking(form)
}

export const BOOK_ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  'booking.create': book,
  'booking.requestMove': (body) =>
    requestSlotChange(id(body.booking), str(body.date, 10), str(body.start, 5), str(body.note, 300) || undefined, str(body.charger, 140) || undefined),
  'booking.requestMore': (body) => requestExtension(id(body.booking), num(body.minutes), str(body.note, 300) || undefined),
}
