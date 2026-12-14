// src/lib/app-portal/business-bookings.ts
import 'server-only'

import {
  checkInWindow,
  CHECK_IN_EARLY_MINUTES,
  noShowAt,
  POLICY_KEYS,
  POLICY_LIMITS,
  POLICY_PRESETS,
  presetOf,
  type PolicyKey,
  type PolicyPreset,
} from '@/lib/booking-policy'
import {
  AT_CHARGER_STATUSES,
  BALANCE_METHOD_LABEL,
  BALANCE_METHODS,
  BOOKING_STATUS_LABEL,
  BUFFER_OPTIONS,
  cancelledLabel,
  DAYS_AHEAD_OPTIONS,
  EXTEND_OPTIONS,
  formatClock,
  formatDateLabel,
  formatMinutes,
  formatSpan,
  karachiNow,
  MAX_LENGTH_OPTIONS,
  MAX_SESSION_KWH,
  minutesBetween,
  NOTICE_OPTIONS,
  PAYOUT_METHOD_LABEL,
  sessionBill,
  slotHasStarted,
  START_STEPS,
  startStep,
  toClock,
  toMinutes,
  type BalanceMethod,
  type BookingStatus,
  type HostSettingsView,
  type PayoutMethod,
} from '@/lib/charger-host'
import { getAdminActor } from '@/lib/db/admin-access'
import { getPlatformPolicy } from '@/lib/db/booking-policy-store'
import { sweepBookings } from '@/lib/db/booking-sweep'
import type { OwnerPortal } from '@/lib/db/business-queries'
import { prisma } from '@/lib/db/client'
import {
  answerRequest,
  checkInBooking,
  checkInByToken,
  completeBookingSession,
  decideBooking,
  extendBooking,
  getRescheduleOptions,
  hostCancelBooking,
  markBookingNoShow,
  markRefundSent,
  rescheduleBooking,
  saveHostSettings,
  startCharging,
} from '@/lib/db/host-actions'
import {
  getHostBookings,
  getHostPastBookings,
  getHostSettings,
  getInvoiceBooking,
  getPayoutAccounts,
  getStationRequests,
  type HostBookingView,
  type StationRequestView,
} from '@/lib/db/host-queries'
import { loadListingFor } from '@/lib/db/portal-access'
import { getSessionUserId } from '@/lib/db/session'
import { formatPkr } from '@/lib/listing-application'
import { can } from '@/lib/team-permissions'
import { formatRelativeTime } from '@/lib/utils'

import { id, num, str, type Body } from './request'

/**
 * The host's bookings in the phone app (lib/screens/business/sections/host:
 * bookings.dart, booking_card.dart, check_in.dart, invoice.dart,
 * booking_rules.dart), and the changes made there.
 *
 * The reads are what business/bookings/page.tsx, HostBookingList,
 * RequestList, HostSettingsForm, the check-in page and the invoice page show,
 * worked out here as JSON: the website's components decide on the client
 * which buttons a booking offers, and the app is told the same answers. Every
 * change goes through the website's own server action, each of which checks
 * the Bookings permission on the booking's listing itself.
 */

// ─── One booking (HostBookingList's BookingCard) ─────────────────────────

const STATUS_TONE: Record<BookingStatus, { tone: string; icon: string }> = {
  pending: { tone: 'warn', icon: 'clock' },
  confirmed: { tone: 'ok', icon: 'okc' },
  declined: { tone: 'bad', icon: 'x' },
  cancelled: { tone: 'unk', icon: 'undo' },
  'checked-in': { tone: 'ok', icon: 'okc' },
  charging: { tone: 'ok', icon: 'bolt' },
  active: { tone: 'ok', icon: 'okc' },
  completed: { tone: 'unk', icon: 'okc' },
  'no-show': { tone: 'bad', icon: 'alert' },
}

/** WorkflowSteps: Pending → Confirmed → Checked in → Charging → Completed; -1 when off the path. */
const STEPS: BookingStatus[] = ['pending', 'confirmed', 'checked-in', 'charging', 'completed']

/** "18:05" in Pakistan time for a stored instant. */
const clockAt = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Karachi' }).format(new Date(iso)) : ''

/** Minutes from now until the booking starts (negative once it has). Pakistan time. */
function minutesUntil(booking: HostBookingView, now: number): number {
  const today = karachiNow(new Date(now))
  const dayDiff = Math.round((Date.parse(`${booking.date}T00:00:00Z`) - Date.parse(`${today.date}T00:00:00Z`)) / 86400000)
  return dayDiff * 1440 + toMinutes(booking.startTime) - today.minutes
}

function bookingCard(booking: HostBookingView, now: number) {
  const status = booking.status as BookingStatus
  const look = STATUS_TONE[status] ?? STATUS_TONE.cancelled
  const today = karachiNow(new Date(now)).date
  const pending = status === 'pending'
  const atCharger = AT_CHARGER_STATUSES.includes(status)
  const until = minutesUntil(booking, now)
  // Bookings made before the workflow existed have no policy: closed by hand from Confirmed.
  const legacy = !booking.policy
  const started = slotHasStarted(booking.date, booking.startTime, new Date(now))
  const pastGrace = booking.policy ? noShowAt(booking.policy, booking.date, booking.startTime) <= now : started
  const cancelled = status === 'cancelled' || status === 'declined'
  const bill = status === 'completed' && booking.amountCharged !== null ? sessionBill({ amountCharged: booking.amountCharged, fee: booking.fee }) : null
  const stepAt = STEPS.indexOf(status === 'active' ? 'checked-in' : status)
  const sessionStart = booking.sessionStart ?? booking.startTime
  const sessionEnd = booking.sessionEnd ?? booking.endTime

  // RecordSessionButton's starting values.
  const recordStart = booking.sessionStart ?? (booking.chargingStartedAt ? clockAt(booking.chargingStartedAt) : booking.startTime)
  const nowPk = karachiNow(new Date(now))
  const recordEnd =
    booking.sessionEnd ??
    (booking.date === nowPk.date && nowPk.minutes < toMinutes(booking.endTime) ? toClock(nowPk.minutes) : booking.endTime)

  return {
    id: booking.id,
    date: booking.date,
    dayLabel: formatDateLabel(booking.date),
    status,
    statusLabel: cancelled ? cancelledLabel(status, booking.cancelledBy, 'host') : (BOOKING_STATUS_LABEL[status] ?? booking.status),
    tone: look.tone,
    icon: look.icon,
    pending,
    atCharger,
    start: formatClock(booking.startTime),
    end: formatClock(booking.endTime),
    chargerLabel: booking.chargerLabel,
    moved: booking.rescheduledFrom
      ? `Moved from ${formatDateLabel(booking.rescheduledFrom.slice(0, 10))}, ${formatClock(booking.rescheduledFrom.slice(11, 16))}`
      : null,
    checkedIn: booking.arrivedAt
      ? `Checked in ${formatRelativeTime(booking.arrivedAt)}${
          booking.checkInMethod === 'qr' ? ' · QR scanned' : booking.checkInMethod === 'manual' ? ' · by hand' : ''
        }`
      : null,
    facts: [
      { label: 'Driver', value: `${booking.driver.name} · ${booking.driver.email}` },
      { label: 'Car', value: booking.vehicle ?? '—' },
      {
        label: 'Charge',
        value:
          booking.fromPct !== null && booking.toPct !== null
            ? `${booking.fromPct}% → ${booking.toPct}%${booking.energyKwh ? ` · ~${booking.energyKwh} kWh` : ''}${
                booking.durationMinutes ? ` · ${formatSpan(booking.durationMinutes)}` : ''
              }`
            : booking.durationMinutes
              ? `Booked by time · ${formatSpan(booking.durationMinutes)}`
              : '—',
      },
      {
        label: 'Advance',
        value: `${formatPkr(booking.fee)} via ${PAYOUT_METHOD_LABEL[booking.payMethod as PayoutMethod] ?? booking.payMethod}`,
      },
      { label: 'Paid by', value: booking.payerName },
      { label: 'Transaction ID', value: booking.reference, mono: true },
      ...(booking.chargingStartedAt ? [{ label: 'Charging from', value: formatClock(clockAt(booking.chargingStartedAt)) }] : []),
    ],
    step: stepAt,
    checkIn: {
      phase: checkInWindow(booking, now),
      early: `Check-in opens at ${formatClock(toClock(Math.max(0, toMinutes(booking.startTime) - CHECK_IN_EARLY_MINUTES)))}: scan the driver’s QR code or tap Driver arrived.`,
    },
    canMove: (status === 'pending' || status === 'confirmed') && until > 0,
    canExtend: status === 'confirmed' || atCharger,
    canCancel: (status === 'confirmed' || status === 'pending') && until > 0,
    move: {
      date: booking.date >= today ? booking.date : today,
      today,
      length: `Same charger, same length (${formatSpan(toMinutes(booking.endTime) - toMinutes(booking.startTime))}).`,
    },
    confirmBy:
      pending && booking.confirmBy
        ? `Confirm by ${formatClock(clockAt(booking.confirmBy))}, or the request is cancelled automatically and the advance is owed back.`
        : null,
    legacyRecord: legacy && started,
    graceOver: !legacy && pastGrace,
    chargingSince: `Charging since ${formatClock(clockAt(booking.chargingStartedAt))}.`,
    noShowText: legacy
      ? 'Marked as a no-show.'
      : 'No check-in by the end of the grace period, so this became a no-show and the charger was freed.',
    bill: bill
      ? {
          facts: [
            { label: 'Session', value: `${formatClock(sessionStart)} – ${formatClock(sessionEnd)}`, mono: true },
            { label: 'Length', value: formatSpan(Math.max(0, minutesBetween(sessionStart, sessionEnd))), mono: true },
            { label: 'Energy', value: `${booking.deliveredKwh ?? '—'} kWh`, mono: true },
            { label: 'Bill', value: formatPkr(bill.total), mono: true },
          ],
          text: `${
            bill.refund > 0
              ? `Advance was ${formatPkr(bill.refund)} more than the bill — due back to the driver.`
              : bill.balance > 0
                ? `Balance ${formatPkr(bill.balance)} paid by ${BALANCE_METHOD_LABEL[booking.balancePaidVia ?? 'cash'].toLowerCase()}.`
                : 'Covered by the advance.'
          }${booking.invoiceNo ? ` Invoice ${booking.invoiceNo}.` : ''}`,
        }
      : null,
    note:
      booking.hostNote && cancelled && booking.cancelledBy === 'system'
        ? booking.hostNote
        : booking.hostNote && cancelled
          ? booking.cancelledBy === 'driver'
            ? 'Cancelled by the driver.'
            : `You told the driver: ${booking.hostNote}`
          : status === 'cancelled' && booking.cancelledBy === 'driver'
            ? 'Cancelled by the driver.'
            : null,
    refund:
      booking.refundDue && booking.refundDue > 0
        ? booking.refundSentAt
          ? { sent: true, text: `Refund of ${formatPkr(booking.refundDue)} sent · ref ${booking.refundReference ?? ''}` }
          : {
              sent: false,
              title: `Refund due: ${formatPkr(booking.refundDue)}`,
              text: ` — send it to the driver (${booking.payerName}), then record the transaction ID.`,
            }
        : null,
    record: {
      title: status === 'completed' ? 'Correct the session' : 'Record the session',
      description: `${formatDateLabel(booking.date)} · ${booking.chargerLabel}. The driver sees this in their charging history and on their invoice.`,
      start: recordStart,
      end: recordEnd,
      kwh: booking.deliveredKwh ? String(booking.deliveredKwh) : '',
      amount: booking.amountCharged !== null && !booking.pricePerKwh ? String(booking.amountCharged) : '',
      paidVia: booking.balancePaidVia && booking.balancePaidVia !== 'advance' ? booking.balancePaidVia : '',
      pricePerKwh: booking.pricePerKwh,
      priceLabel: booking.pricePerKwh ? formatPkr(booking.pricePerKwh) : '',
      fee: booking.fee,
    },
  }
}

// ─── One request (RequestList) ───────────────────────────────────────────

const REQUEST_STATE: Record<StationRequestView['status'], { label: string; tone: string }> = {
  open: { label: 'Waiting for you', tone: 'warn' },
  accepted: { label: 'Accepted', tone: 'ok' },
  declined: { label: 'Declined', tone: 'bad' },
  answered: { label: 'Answered', tone: 'unk' },
  withdrawn: { label: 'Withdrawn', tone: 'unk' },
}

function requestCard(request: StationRequestView) {
  const open = request.status === 'open'
  const change = request.kind === 'slot-change' || request.kind === 'extend'
  const extend = request.kind === 'extend'
  const state = REQUEST_STATE[request.status]
  const asks = extend
    ? ['asks for', `${request.extraMinutes} more minutes`, ' on their booking']
    : [
        change ? 'asks to move their booking to' : 'asks if a charger is free on',
        `${formatDateLabel(request.date)}, ${formatClock(request.startTime)}`,
        request.chargerId && request.booking ? ' on another charger' : '',
      ]
  return {
    id: request.id,
    state: state.label,
    tone: state.tone,
    head: `${extend ? 'More time' : change ? 'Change of time' : 'Availability question'} · ${formatRelativeTime(request.createdAt)}`,
    driver: request.driver.name,
    asks,
    bookedNow:
      change && request.booking
        ? `Booked now: ${formatDateLabel(request.booking.date)}, ${formatClock(request.booking.startTime)}–${formatClock(request.booking.endTime)} · ${
            request.booking.chargerLabel
          } · ${BOOKING_STATUS_LABEL[request.booking.status as BookingStatus] ?? request.booking.status}`
        : null,
    note: request.note ?? '',
    email: request.driver.email,
    open,
    change,
    placeholder: change ? 'Reply to the driver (optional)' : 'e.g. Yes, charger 2 is usually free then — book it from the station page.',
    replied:
      !open && (request.reply || request.answeredByName)
        ? `${request.answeredByName ? `${request.answeredByName} replied` : 'Replied'}${
            request.answeredAt ? ` ${formatRelativeTime(request.answeredAt)}` : ''
          }${request.reply ? `: “${request.reply}”` : '.'}`
        : null,
  }
}

// ─── The Bookings page (business/bookings/page.tsx) ──────────────────────

const TABS = [
  { key: 'live', label: 'Live & today' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'requests', label: 'Requests' },
  { key: 'past', label: 'Past' },
] as const
type Tab = (typeof TABS)[number]['key']

export async function businessBookings(portal: OwnerPortal, wantedTab: string | undefined) {
  const { listing, access } = portal
  const today = karachiNow().date
  // Lapsed requests and no-shows are settled before anything is shown.
  await sweepBookings()
  const [settings, accounts, current, past, requests, platformPolicy] = await Promise.all([
    getHostSettings(listing.id),
    getPayoutAccounts(listing.id),
    getHostBookings(listing.id, today),
    getHostPastBookings(listing.id, today),
    getStationRequests(listing.id),
    getPlatformPolicy(),
  ])
  const now = Date.now()

  const todays = current.filter((booking) => booking.date === today && booking.status !== 'declined')
  const upcoming = current.filter((booking) => booking.date > today && (booking.status === 'pending' || booking.status === 'confirmed'))
  const charging = current.filter((booking) => AT_CHARGER_STATUSES.includes(booking.status)).length
  const refunds = [...current, ...past].filter(
    (booking, index, all) => (booking.refundDue ?? 0) > 0 && !booking.refundSentAt && all.findIndex((b) => b.id === booking.id) === index,
  )
  const refundTotal = refunds.reduce((sum, booking) => sum + (booking.refundDue ?? 0), 0)
  const pending = current.filter((booking) => booking.status === 'pending').length
  const openRequests = requests.filter((request) => request.status === 'open').length
  const noShows = past.filter((booking) => booking.status === 'no-show').length

  const tab: Tab = TABS.some((item) => item.key === wantedTab) ? (wantedTab as Tab) : todays.length > 0 ? 'live' : 'upcoming'
  const counts: Record<Tab, number> = { live: todays.length, upcoming: upcoming.length, requests: openRequests, past: past.length }

  return {
    ok: true,
    listing: { id: listing.id, name: listing.businessName },
    subtitle:
      charging > 0
        ? `${charging} car${charging === 1 ? '' : 's'} at the charger`
        : pending > 0
          ? `${pending} waiting for you to confirm`
          : 'Slots drivers have booked',
    tab,
    tabs: TABS.map((item) => ({ key: item.key, label: item.label, count: counts[item.key] })),
    stats: [
      { label: 'At the charger', value: charging, sub: 'Checked in or charging', dot: charging > 0 ? 'ok' : null, lit: charging > 0 },
      {
        label: 'To confirm',
        value: pending,
        sub: pending > 0 ? 'Check the advance, then confirm' : 'Nothing waiting on you',
        dot: pending > 0 ? 'warn' : null,
        lit: pending > 0 && charging === 0,
      },
      { label: 'Requests', value: openRequests, sub: openRequests ? 'Drivers waiting for an answer' : 'None open', dot: openRequests > 0 ? 'warn' : null },
      {
        label: 'Refunds to send',
        value: refundTotal,
        unit: 'PKR',
        sub: refunds.length > 0 ? `${refunds.length} driver${refunds.length === 1 ? '' : 's'} waiting` : `${todays.length} booked today`,
        dot: refunds.length > 0 ? 'warn' : null,
      },
      { label: 'No-shows', value: noShows, sub: 'In the last 30 days' },
    ],
    notice:
      listing.status !== 'approved'
        ? { title: 'Bookings open once you are live.', text: 'Drivers can book once your listing is live on the map.', tone: 'warn' }
        : !settings.bookingEnabled
          ? {
              title: 'Bookings are switched off.',
              text: 'Drivers see your price but cannot reserve a slot. Turn on Take bookings to start.',
              tone: 'info',
            }
          : null,
    live: todays.map((booking) => bookingCard(booking, now)),
    upcoming: upcoming.map((booking) => bookingCard(booking, now)),
    past: past.map((booking) => bookingCard(booking, now)),
    requests: requests.map(requestCard),
    extendOptions: EXTEND_OPTIONS,
    balanceMethods: BALANCE_METHODS.map((key) => ({ key, label: BALANCE_METHOD_LABEL[key] })),
    maxSessionKwh: MAX_SESSION_KWH,
    rules: bookingRules(settings, {
      editable: { pricing: can(access, 'pricing'), slots: can(access, 'slots'), schedule: can(access, 'schedule') },
      weeklyHours: Boolean(listing.weeklyHours),
      canPayouts: can(access, 'payouts'),
      payoutAccounts: accounts.length,
      platformPolicy,
    }),
  }
}

/** HostSettingsForm's props and option lists. */
function bookingRules(
  settings: HostSettingsView,
  extra: {
    editable: { pricing: boolean; slots: boolean; schedule: boolean }
    weeklyHours: boolean
    canPayouts: boolean
    payoutAccounts: number
    platformPolicy: Record<PolicyKey, number>
  },
) {
  return {
    /*
      As HostSettingsForm: bookings are same day for every listing, and a notice
      longer than that (an older 1-day row) is no longer offered, so it shows as
      none. The phone's pickers are only ever handed values that are in their lists.
    */
    initial: {
      ...settings,
      slotMinutes: startStep(settings),
      daysAhead: DAYS_AHEAD_OPTIONS[0],
      minNoticeMinutes: (NOTICE_OPTIONS as readonly number[]).includes(settings.minNoticeMinutes) ? settings.minNoticeMinutes : 0,
      overrides: settings.overrides ?? {},
    },
    editable: extra.editable,
    weeklyHours: extra.weeklyHours,
    canPayouts: extra.canPayouts,
    payoutAccounts: extra.payoutAccounts,
    hasPayoutAccount: extra.payoutAccounts > 0,
    startSteps: START_STEPS.map((minutes) => ({ value: minutes, label: minutes < 60 ? `${minutes} minutes` : '1 hour' })),
    buffers: BUFFER_OPTIONS.map((minutes) => ({ value: minutes, label: formatMinutes(minutes) })),
    daysAhead: DAYS_AHEAD_OPTIONS.map((days) => ({ value: days, label: days === 1 ? 'Today only' : `${days} days ahead` })),
    notices: NOTICE_OPTIONS.map((minutes) => ({ value: minutes, label: minutes === 0 ? 'Any time before' : `${formatMinutes(minutes)} before` })),
    maxLengths: MAX_LENGTH_OPTIONS.map((minutes) => ({ value: minutes, label: formatMinutes(minutes) })),
    policy: POLICY_KEYS.map((key) => ({ key, ...POLICY_LIMITS[key] })),
    platformPolicy: extra.platformPolicy,
    // Flexible / Standard / Strict, one tap each (HostSettingsForm); a null value is "the platform default".
    presets: (Object.keys(POLICY_PRESETS) as PolicyPreset[]).map((key) => ({ key, ...POLICY_PRESETS[key] })),
    preset: presetOf(settings.overrides ?? {}),
  }
}

// ─── Reads opened from one booking ───────────────────────────────────────

/** A booking on a listing this account manages bookings for, or null. */
async function managedBooking(bookingId: string) {
  if (!bookingId) return null
  const booking = await prisma.chargerBooking.findUnique({ where: { id: bookingId }, select: { id: true, businessId: true } })
  if (!booking?.businessId) return null
  return (await loadListingFor(booking.businessId, 'bookings')) ? booking : null
}

const NOT_FOUND = { ok: false, message: 'That booking was not found, or you cannot manage it.' }

/** `businessMoveTimes`: free start times on a day (getRescheduleOptions). */
export async function moveTimes(bookingId: string, date: string) {
  const result = await getRescheduleOptions(bookingId, date)
  if (!result.ok) return { ok: false, message: result.message ?? 'Could not load times.' }
  return {
    ok: true,
    dateLabel: /^\d{4}-\d{2}-\d{2}$/.test(date) ? formatDateLabel(date) : null,
    note: result.message ?? null,
    starts: result.starts.map((option) => ({ start: option.start, label: formatClock(option.start) })),
  }
}

/** `businessReceipt`: the receipt the driver attached (an image inline, a PDF by link). */
export async function receipt(bookingId: string) {
  if (!(await managedBooking(bookingId))) return NOT_FOUND
  const row = await prisma.chargerBooking.findUnique({ where: { id: bookingId }, select: { receiptMime: true, receiptBytes: true } })
  if (!row) return NOT_FOUND
  if (row.receiptMime === 'application/pdf') return { ok: true, pdf: true }
  return { ok: true, pdf: false, dataUrl: `data:${row.receiptMime};base64,${Buffer.from(row.receiptBytes).toString('base64')}` }
}

const issued = (date: Date) =>
  new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' }).format(date)

/** `businessInvoice`: invoice/[id]/page.tsx for a session on the account's listing. */
export async function invoice(bookingId: string) {
  if (!(await managedBooking(bookingId))) return NOT_FOUND
  const booking = await getInvoiceBooking(bookingId)
  if (!booking || booking.status !== 'completed' || booking.amountCharged === null || !booking.invoiceNo) {
    return { ok: false, message: 'There is no invoice for this booking yet.' }
  }
  const start = booking.sessionStart ?? booking.startTime
  const end = booking.sessionEnd ?? booking.endTime
  const bill = sessionBill({ amountCharged: booking.amountCharged, fee: booking.fee })
  const rate = booking.pricePerKwh
  const business = booking.business
  return {
    ok: true,
    invoiceNo: booking.invoiceNo,
    issued: `Issued ${booking.completedAt ? issued(booking.completedAt) : formatDateLabel(booking.date)}`,
    billedTo: { name: booking.user.name, email: booking.user.email, vehicle: booking.vehicle ?? '' },
    site: {
      name: business?.businessName ?? 'Partner charger',
      lines: [business?.address, business?.city].filter((line): line is string => Boolean(line)),
      phone: business?.phone ?? '',
      host: 'Hosted by a plugpk partner',
    },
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
    paidNote:
      bill.balance > 0 && booking.balancePaidVia
        ? `Paid by ${BALANCE_METHOD_LABEL[booking.balancePaidVia as BalanceMethod].toLowerCase()}`
        : bill.balance === 0 && bill.refund === 0
          ? 'Covered in full by the advance'
          : '',
    reference: booking.reference,
    booked: formatDateLabel(booking.createdAt.toISOString().slice(0, 10)),
  }
}

// ─── Check-in from a driver's QR (check-in/[token]/page.tsx) ─────────────

export async function checkInView(token: string) {
  const valid = token.length >= 16 && token.length <= 64 && /^[\w-]+$/.test(token)
  if (valid) await sweepBookings()
  const booking = valid
    ? await prisma.chargerBooking.findUnique({
        where: { checkInToken: token },
        select: {
          id: true,
          status: true,
          date: true,
          startTime: true,
          endTime: true,
          chargerLabel: true,
          vehicle: true,
          userId: true,
          stationId: true,
          businessId: true,
          user: { select: { name: true } },
          business: { select: { businessName: true } },
          station: { select: { name: true } },
        },
      })
    : null
  // The same people checkInByToken lets confirm it.
  const isHost = booking
    ? booking.stationId
      ? (await getAdminActor()) !== null
      : booking.businessId !== null && (await loadListingFor(booking.businessId, 'bookings')) !== null
    : false
  const viewer = await getSessionUserId()

  if (!booking || (!isHost && booking.userId !== viewer)) {
    return {
      ok: true,
      state: 'invalid',
      title: 'This code cannot be used here.',
      text: 'It is not a valid check-in code, or you are not signed in as the host of this charger. Hosts: sign in with the listing owner’s account, or a team account with access to Bookings, and scan again.',
    }
  }
  const listing = booking.station?.name ?? booking.business?.businessName ?? 'Charger'
  const status = booking.status as BookingStatus
  const when = `${formatDateLabel(booking.date)}, ${formatClock(booking.startTime)} – ${formatClock(booking.endTime)}`
  if (!isHost) {
    return {
      ok: true,
      state: 'driver',
      eyebrow: 'Your check-in code',
      title: 'Show this QR code to the host.',
      text: `${listing} · ${when}. The host scans it with their phone to check you in.`,
    }
  }

  const note =
    status === 'no-show'
      ? { text: 'This booking became a no-show after the grace period. If the driver is here now, you can still check them in.', tone: 'muted' }
      : status === 'checked-in'
        ? { text: 'Checked in. Start charging when the car is plugged in.', tone: 'ok' }
        : status === 'charging'
          ? { text: 'Charging. Complete the session from Bookings when the car leaves.', tone: 'info' }
          : status === 'pending'
            ? { text: 'This booking is not confirmed yet. Confirm it under Bookings first.', tone: 'warn' }
            : status === 'confirmed'
              ? null
              : { text: `This booking is ${BOOKING_STATUS_LABEL[status]?.toLowerCase() ?? booking.status}; there is nothing to check in.`, tone: 'muted' }

  return {
    ok: true,
    state: 'host',
    id: booking.id,
    eyebrow: `Check-in · ${listing}`,
    driver: booking.user.name,
    facts: [
      { label: 'Booking', value: when },
      { label: 'Charger', value: booking.chargerLabel },
      { label: 'Car', value: booking.vehicle ?? '—' },
      { label: 'Status', value: BOOKING_STATUS_LABEL[status] ?? booking.status },
    ],
    note,
    confirm: status === 'confirmed' ? 'Confirm arrival' : status === 'no-show' ? 'Driver is here — check in' : null,
    startCharging: status === 'checked-in',
    bookings: { admin: Boolean(booking.stationId || !booking.businessId), listing: booking.businessId ?? '' },
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

const text = (value: unknown, max: number) => str(value, max)

export const BOOKING_ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  'booking.checkIn': (body) => checkInBooking(id(body.id)),
  'booking.noShow': (body) => markBookingNoShow(id(body.id)),
  'booking.decide': (body) =>
    decideBooking(id(body.id), str(body.decision, 20) as 'confirmed' | 'declined', text(body.note, 300) || undefined),
  'booking.cancel': (body) => hostCancelBooking(id(body.id), text(body.reason, 300)),
  'booking.extend': (body) => extendBooking(id(body.id), num(body.minutes)),
  'booking.move': (body) => rescheduleBooking(id(body.id), str(body.date, 10), str(body.start, 5), text(body.note, 300) || undefined),
  'booking.startCharging': (body) => startCharging(id(body.id)),
  'booking.refundSent': (body) => markRefundSent(id(body.id), text(body.reference, 60)),
  'booking.complete': (body) =>
    completeBookingSession(id(body.id), {
      sessionStart: str(body.sessionStart, 5),
      sessionEnd: str(body.sessionEnd, 5),
      deliveredKwh: num(body.deliveredKwh),
      amountCharged: typeof body.amountCharged === 'number' ? body.amountCharged : null,
      balancePaidVia: (BALANCE_METHODS as string[]).includes(str(body.balancePaidVia, 20))
        ? (str(body.balancePaidVia, 20) as BalanceMethod)
        : null,
    }),
  'request.answer': (body) =>
    answerRequest(id(body.id), str(body.action, 10) as 'accept' | 'decline' | 'answer', text(body.reply, 300) || undefined),
  'checkIn.confirm': (body) => checkInByToken(str(body.token, 64)),
  'bookingRules.save': (body) => saveRules(body),
}

/** `bookingRules.save`: HostSettingsForm's values, as it sends them to saveHostSettings. */
function saveRules(body: Body) {
  const raw = (body.settings && typeof body.settings === 'object' ? body.settings : {}) as Body
  const rawOverrides = (raw.overrides && typeof raw.overrides === 'object' ? raw.overrides : {}) as Body
  const overrides: Partial<Record<PolicyKey, number | null>> = {}
  for (const key of POLICY_KEYS) {
    const value = rawOverrides[key]
    overrides[key] = typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  const settings: HostSettingsView = {
    pricePerKwh: typeof raw.pricePerKwh === 'number' ? raw.pricePerKwh : null,
    bookingEnabled: raw.bookingEnabled === true,
    bookingFee: num(raw.bookingFee),
    slotMinutes: num(raw.slotMinutes),
    openTime: str(raw.openTime, 5),
    closeTime: str(raw.closeTime, 5),
    bufferMinutes: num(raw.bufferMinutes),
    daysAhead: num(raw.daysAhead),
    minNoticeMinutes: num(raw.minNoticeMinutes),
    maxBookingMinutes: num(raw.maxBookingMinutes),
    overrides,
  }
  return saveHostSettings(id(body.listing), settings)
}
