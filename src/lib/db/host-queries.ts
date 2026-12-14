// src/lib/db/host-queries.ts
import 'server-only'

import {
  DEFAULT_HOST_SETTINGS,
  type BookingCar,
  type BalanceMethod,
  type BookingStatus,
  type HostSettingsView,
  type PayoutAccountView,
  type PayoutMethod,
} from '@/lib/charger-host'

import { parsePolicy, type BookingPolicyValues } from '@/lib/booking-policy'
import { DEFAULT_PRICING, parseTimePrices, type PricingExtras } from '@/lib/pricing'
import { isSampleListing } from '@/lib/sample-listings'

import { overridesOf } from './booking-policy-store'
import { prisma } from './client'
import { getPaymentAccounts } from './listing-fee'

/**
 * Reads for running a listing: its price and booking rules, where it is paid,
 * and who has booked. Receipt and QR bytes are never selected here; each has
 * its own route that checks who is asking.
 */

/**
 * Cars a driver can pick when booking: anything with a plug and a battery size
 * on record, the same set the charging calculator offers. Five numbers a car.
 */
export async function getBookingCars(): Promise<BookingCar[]> {
  const rows = await prisma.car.findMany({
    where: { category: { in: ['EV', 'PHEV', 'REEV'] }, batteryCapacity: { gt: 0 } },
    select: { slug: true, fullName: true, brand: true, batteryCapacity: true, acCharging: true, dcCharging: true },
  })
  return rows
    .map((row) => ({
      slug: row.slug,
      name: row.fullName,
      brand: row.brand,
      batteryKwh: row.batteryCapacity as number,
      acKw: row.acCharging,
      dcKw: row.dcCharging,
    }))
    .sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name))
    .map(({ brand: _brand, ...car }) => car)
}

export async function getHostSettings(businessId: string): Promise<HostSettingsView> {
  const row = await prisma.hostSettings.findUnique({ where: { businessId } })
  if (!row) return { ...DEFAULT_HOST_SETTINGS, overrides: overridesOf(null) }
  return {
    pricePerKwh: row.pricePerKwh,
    bookingEnabled: row.bookingEnabled,
    bookingFee: row.bookingFee,
    slotMinutes: row.slotMinutes,
    openTime: row.openTime,
    closeTime: row.closeTime,
    overrides: overridesOf(row),
    bufferMinutes: row.bufferMinutes,
    daysAhead: row.daysAhead,
    minNoticeMinutes: row.minNoticeMinutes,
    maxBookingMinutes: row.maxBookingMinutes,
  }
}

export async function getPayoutAccounts(businessId: string): Promise<PayoutAccountView[]> {
  const rows = await prisma.payoutAccount.findMany({
    where: { businessId },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      method: true,
      provider: true,
      accountTitle: true,
      accountNumber: true,
      iban: true,
      qrMime: true,
    },
  })
  return rows.map((row) => ({
    id: row.id,
    method: row.method as PayoutMethod,
    provider: row.provider,
    accountTitle: row.accountTitle,
    accountNumber: row.accountNumber,
    iban: row.iban,
    hasQr: Boolean(row.qrMime),
  }))
}

/**
 * What the public station page shows for a partner listing: the price, and —
 * only when the host takes bookings and has somewhere to be paid — the booking
 * terms and payout accounts. A listing that is not live shows nothing.
 */
/** A listing's pricing beyond the base price; the defaults where it has none. */
export async function getPricing(businessId: string): Promise<PricingExtras> {
  const row = await prisma.hostPricing.findUnique({ where: { businessId } })
  if (!row) return DEFAULT_PRICING
  return {
    minimumCharge: row.minimumCharge,
    idleFeePerMinute: row.idleFeePerMinute,
    idleGraceMinutes: row.idleGraceMinutes,
    timePrices: parseTimePrices(row.timePrices),
    nextPricePerKwh: row.nextPricePerKwh,
    nextPriceFrom: row.nextPriceFrom,
  }
}

export async function getPublicHostOffer(businessId: string): Promise<{
  settings: HostSettingsView
  accounts: PayoutAccountView[]
  pricing: PricingExtras
} | null> {
  // The station page is public and pre-rendered. If this lookup fails the
  // listing still renders, just without a price or booking panel.
  try {
    const business = await prisma.business.findUnique({ where: { id: businessId }, select: { status: true } })
    if (business?.status !== 'approved') return null
    const [settings, accounts, pricing] = await Promise.all([getHostSettings(businessId), getPayoutAccounts(businessId), getPricing(businessId)])
    return { settings, accounts, pricing }
  } catch (error) {
    console.error('[host] could not load the booking offer', businessId, error)
    return null
  }
}

const BOOKING_LIST_SELECT = {
  id: true,
  businessId: true,
  stationId: true,
  chargerId: true,
  chargerLabel: true,
  date: true,
  startTime: true,
  endTime: true,
  status: true,
  fee: true,
  pricePerKwh: true,
  payMethod: true,
  payerName: true,
  reference: true,
  vehicle: true,
  fromPct: true,
  toPct: true,
  energyKwh: true,
  durationMinutes: true,
  hostNote: true,
  decidedAt: true,
  createdAt: true,
  rescheduledFrom: true,
  cancelledBy: true,
  arrivedAt: true,
  completedAt: true,
  sessionStart: true,
  sessionEnd: true,
  deliveredKwh: true,
  amountCharged: true,
  balancePaidVia: true,
  invoiceNo: true,
  checkInMethod: true,
  chargingStartedAt: true,
  confirmBy: true,
  policy: true,
  minimumCharge: true,
  idleFeePerMinute: true,
  refundDue: true,
  refundSentAt: true,
  refundReference: true,
} as const

export interface BookingView {
  id: string
  businessId: string | null
  stationId: string | null
  chargerId: string
  chargerLabel: string
  date: string
  startTime: string
  endTime: string
  status: BookingStatus
  fee: number
  pricePerKwh: number | null
  payMethod: string
  payerName: string
  reference: string
  vehicle: string | null
  fromPct: number | null
  toPct: number | null
  energyKwh: number | null
  durationMinutes: number | null
  hostNote: string | null
  decidedAt: string | null
  createdAt: string
  /** The slot it had before the host moved it, e.g. '2026-11-20 14:00'. */
  rescheduledFrom: string | null
  /** driver | host | system, when cancelled. */
  cancelledBy: 'driver' | 'host' | 'system' | null
  /** When the driver checked in (QR or the host's "Driver arrived"). */
  arrivedAt: string | null
  completedAt: string | null
  /** The recorded session, once the host has completed the booking. */
  sessionStart: string | null
  sessionEnd: string | null
  deliveredKwh: number | null
  amountCharged: number | null
  balancePaidVia: BalanceMethod | null
  invoiceNo: string | null
  checkInMethod: 'qr' | 'manual' | null
  chargingStartedAt: string | null
  confirmBy: string | null
  /** The rules this booking was made under; null on bookings made before policies. */
  policy: BookingPolicyValues | null
  /** The listing's minimum charge and overstay fee, as booked. */
  minimumCharge: number | null
  idleFeePerMinute: number | null
  /** Rupees owed back to the driver, and whether the host has sent them. */
  refundDue: number | null
  refundSentAt: string | null
  refundReference: string | null
}

type BookingRecord = {
  [K in keyof typeof BOOKING_LIST_SELECT]: unknown
}

function toView(
  row: BookingRecord & {
    decidedAt: Date | null
    createdAt: Date
    arrivedAt: Date | null
    completedAt: Date | null
    chargingStartedAt: Date | null
    confirmBy: Date | null
    refundSentAt: Date | null
    policy: string | null
  },
): BookingView {
  return {
    ...(row as unknown as BookingView),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    arrivedAt: row.arrivedAt?.toISOString() ?? null,
    completedAt: row.completedAt?.toISOString() ?? null,
    chargingStartedAt: row.chargingStartedAt?.toISOString() ?? null,
    confirmBy: row.confirmBy?.toISOString() ?? null,
    refundSentAt: row.refundSentAt?.toISOString() ?? null,
    policy: parsePolicy(row.policy),
  }
}

export interface HostBookingView extends BookingView {
  driver: { name: string; email: string }
}

/**
 * A host's bookings from a day onwards, soonest first — plus any earlier one
 * still in progress (confirmed, checked in, charging) or with a refund not yet
 * sent, so nothing that needs the host can drop off the list.
 */
export async function getHostBookings(businessId: string, fromDate: string): Promise<HostBookingView[]> {
  const rows = await prisma.chargerBooking.findMany({
    where: { businessId, OR: [{ date: { gte: fromDate } }, { status: { in: ['confirmed', 'checked-in', 'charging'] } }, { refundDue: { gt: 0 }, refundSentAt: null }] },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    take: 300,
    select: { ...BOOKING_LIST_SELECT, user: { select: { name: true, email: true } } },
  })
  return rows.map((row) => ({ ...toView(row), driver: row.user }))
}

/**
 * A host's earlier bookings, newest first: the days before `beforeDate`, plus
 * anything already over on or after it (completed, cancelled, declined,
 * no-show). For the Past tab and live monitoring.
 */
export async function getHostPastBookings(businessId: string, beforeDate: string, days = 30): Promise<HostBookingView[]> {
  const since = new Date(Date.parse(`${beforeDate}T00:00:00Z`) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const rows = await prisma.chargerBooking.findMany({
    where: {
      businessId,
      OR: [
        { date: { gte: since }, OR: [{ date: { lt: beforeDate } }, { status: { in: ['completed', 'cancelled', 'declined', 'no-show'] } }] },
        // A refund still owed stays here however old, until it is marked sent.
        { refundDue: { gt: 0 }, refundSentAt: null },
      ],
    },
    orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    take: 300,
    select: { ...BOOKING_LIST_SELECT, user: { select: { name: true, email: true } } },
  })
  return rows.map((row) => ({ ...toView(row), driver: row.user }))
}

export interface StationRequestView {
  id: string
  /** slot-change: move the booking; extend: more time at the end; availability: a question. */
  kind: 'slot-change' | 'extend' | 'availability'
  status: 'open' | 'accepted' | 'declined' | 'answered' | 'withdrawn'
  date: string
  startTime: string
  /** A move to another charger (its id), when the driver chose one. */
  chargerId: string | null
  /** For "extend": how many minutes more. */
  extraMinutes: number | null
  note: string | null
  reply: string | null
  answeredByName: string | null
  createdAt: string
  answeredAt: string | null
  driver: { name: string; email: string }
  /** For a slot change: the booking as it stands now. */
  booking: { id: string; date: string; startTime: string; endTime: string; chargerLabel: string; status: string } | null
  /** Where it was asked — for the driver's list. */
  listingName: string
}

const REQUEST_SELECT = {
  id: true,
  kind: true,
  status: true,
  date: true,
  startTime: true,
  chargerId: true,
  extraMinutes: true,
  note: true,
  reply: true,
  answeredByName: true,
  createdAt: true,
  answeredAt: true,
  user: { select: { name: true, email: true } },
  booking: { select: { id: true, date: true, startTime: true, endTime: true, chargerLabel: true, status: true } },
  business: { select: { businessName: true } },
  station: { select: { name: true } },
} as const

type RequestRow = {
  id: string
  kind: string
  status: string
  date: string
  startTime: string
  chargerId: string | null
  extraMinutes: number | null
  note: string | null
  reply: string | null
  answeredByName: string | null
  createdAt: Date
  answeredAt: Date | null
  user: { name: string; email: string }
  booking: StationRequestView['booking']
  business: { businessName: string } | null
  station: { name: string } | null
}

function toRequestView(row: RequestRow): StationRequestView {
  return {
    id: row.id,
    kind: row.kind === 'availability' ? 'availability' : row.kind === 'extend' ? 'extend' : 'slot-change',
    status: (['open', 'accepted', 'declined', 'answered', 'withdrawn'] as const).find((s) => s === row.status) ?? 'open',
    date: row.date,
    startTime: row.startTime,
    chargerId: row.chargerId,
    extraMinutes: row.extraMinutes,
    note: row.note,
    reply: row.reply,
    answeredByName: row.answeredByName,
    createdAt: row.createdAt.toISOString(),
    answeredAt: row.answeredAt?.toISOString() ?? null,
    driver: row.user,
    booking: row.booking,
    listingName: row.business?.businessName ?? row.station?.name ?? 'Charger',
  }
}

/** A station's requests: every open one, then the last 30 days answered. */
export async function getStationRequests(businessId: string): Promise<StationRequestView[]> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const rows = await prisma.stationRequest.findMany({
    where: { businessId, OR: [{ status: 'open' }, { createdAt: { gte: since } }] },
    orderBy: [{ status: 'desc' }, { createdAt: 'desc' }],
    take: 200,
    select: REQUEST_SELECT,
  })
  // 'open' sorts after the answered states alphabetically; put it first.
  return rows.map(toRequestView).sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open'))
}

/** Requests at the team's own stations, for the Super Admin: every open one, then the last 30 days answered. */
export async function getTeamStationRequests(): Promise<StationRequestView[]> {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
  const rows = await prisma.stationRequest.findMany({
    where: { stationId: { not: null }, OR: [{ status: 'open' }, { createdAt: { gte: since } }] },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: REQUEST_SELECT,
  })
  return rows.map(toRequestView).sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open'))
}

/** What a driver has asked stations, newest first. */
export async function getMyRequests(userId: string): Promise<StationRequestView[]> {
  const rows = await prisma.stationRequest.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: REQUEST_SELECT,
  })
  return rows.map(toRequestView)
}

export interface DriverBookingView extends BookingView {
  listingName: string
  listingCity: string
  /** The public page of the station or partner listing it was booked at. */
  listingHref: string
}

/** A driver's own bookings, newest first. */
export async function getMyBookings(userId: string): Promise<DriverBookingView[]> {
  const rows = await prisma.chargerBooking.findMany({
    where: { userId },
    orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    take: 100,
    select: {
      ...BOOKING_LIST_SELECT,
      business: { select: { id: true, businessName: true, city: true } },
      station: { select: { slug: true, name: true, city: true } },
    },
  })
  return rows.map((row) => ({
    ...toView(row),
    listingName: row.station?.name ?? row.business?.businessName ?? 'Charger',
    listingCity: row.station?.city ?? row.business?.city ?? '',
    listingHref: row.station ? `/station/${row.station.slug}` : `/station/${row.business?.id ?? ''}`,
  }))
}

export interface StationBookingView extends HostBookingView {
  stationName: string
  stationSlug: string
}

/** Bookings at operator stations from a day onwards, for the team to decide. */
export async function getStationBookings(fromDate: string): Promise<StationBookingView[]> {
  const rows = await prisma.chargerBooking.findMany({
    where: { stationId: { not: null }, OR: [{ date: { gte: fromDate } }, { status: { in: ['confirmed', 'checked-in', 'charging'] } }, { refundDue: { gt: 0 }, refundSentAt: null }] },
    orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
    take: 300,
    select: {
      ...BOOKING_LIST_SELECT,
      user: { select: { name: true, email: true } },
      station: { select: { name: true, slug: true } },
    },
  })
  return rows.map((row) => ({
    ...toView(row),
    driver: row.user,
    stationName: row.station?.name ?? '',
    stationSlug: row.station?.slug ?? '',
  }))
}

/** A station's booking rules for the admin form; defaults when never set. */
export async function getStationBookingSettings(stationId: string): Promise<HostSettingsView> {
  const row = await prisma.stationBookingSettings.findUnique({ where: { stationId } })
  if (!row) return { ...DEFAULT_HOST_SETTINGS, slotMinutes: 30, overrides: overridesOf(null) }
  return {
    pricePerKwh: row.pricePerKwh,
    bookingEnabled: row.bookingEnabled,
    bookingFee: row.bookingFee,
    slotMinutes: row.slotMinutes,
    openTime: row.openTime,
    closeTime: row.closeTime,
    overrides: overridesOf(row),
    bufferMinutes: row.bufferMinutes,
    daysAhead: row.daysAhead,
    minNoticeMinutes: row.minNoticeMinutes,
    maxBookingMinutes: row.maxBookingMinutes,
  }
}

/**
 * The public booking offer for an operator station: its rules and plugpk's
 * own payment accounts. Null when it takes no bookings — off, a sample
 * listing, or no plugpk account configured. Never throws: the station page
 * still renders without it.
 */
export async function getPublicStationOffer(stationId: string): Promise<{
  settings: HostSettingsView
  accounts: PayoutAccountView[]
  /** plugpk's own stations are priced from /admin with the base price alone. */
  pricing: PricingExtras
} | null> {
  if (isSampleListing(stationId)) return null
  try {
    const settings = await getStationBookingSettings(stationId)
    const accounts: PayoutAccountView[] = getPaymentAccounts().map((account) => ({
      id: `plugpk-${account.method}`,
      method: account.method,
      provider: account.method === 'bank' ? account.provider : null,
      accountTitle: account.accountTitle,
      accountNumber: account.accountNumber,
      iban: account.iban,
      hasQr: false,
    }))
    return { settings, accounts, pricing: DEFAULT_PRICING }
  } catch (error) {
    console.error('[station] could not load the booking offer', stationId, error)
    return null
  }
}

/** A host's recorded sessions, newest first, for the earnings summary and history. */
export async function getHostSessions(businessId: string, take = 200): Promise<HostBookingView[]> {
  const rows = await prisma.chargerBooking.findMany({
    where: { businessId, status: 'completed' },
    orderBy: [{ date: 'desc' }, { startTime: 'desc' }],
    take,
    select: { ...BOOKING_LIST_SELECT, user: { select: { name: true, email: true } } },
  })
  return rows.map((row) => ({ ...toView(row), driver: row.user }))
}

/** Everything an invoice prints, for one booking, with who may see it. */
export async function getInvoiceBooking(bookingId: string) {
  return prisma.chargerBooking.findUnique({
    where: { id: bookingId },
    select: {
      ...BOOKING_LIST_SELECT,
      userId: true,
      user: { select: { name: true, email: true } },
      business: { select: { userId: true, businessName: true, address: true, city: true, phone: true, email: true } },
      station: { select: { name: true, street: true, area: true, city: true, phone: true, network: true } },
    },
  })
}

export interface RefundView extends HostBookingView {
  listingName: string
  listingHref: string
}

/** Every refund owed and not yet marked sent, across all listings, for the Super Admin. */
export async function getUnsentRefunds(): Promise<RefundView[]> {
  const rows = await prisma.chargerBooking.findMany({
    where: { refundDue: { gt: 0 }, refundSentAt: null },
    orderBy: { decidedAt: 'asc' },
    take: 200,
    select: {
      ...BOOKING_LIST_SELECT,
      user: { select: { name: true, email: true } },
      business: { select: { id: true, businessName: true } },
      station: { select: { name: true, slug: true } },
    },
  })
  return rows.map((row) => ({
    ...toView(row),
    driver: row.user,
    listingName: row.station?.name ?? row.business?.businessName ?? 'Charger',
    listingHref: row.station ? `/station/${row.station.slug}` : `/station/${row.business?.id ?? ''}`,
  }))
}
