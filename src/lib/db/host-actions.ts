// src/lib/db/host-actions.ts
'use server'

import { BOOKINGS_LIVE, BOOKINGS_OFF_MESSAGE } from '@/lib/bookings-live'

import { randomUUID } from 'node:crypto'

import { revalidatePath } from 'next/cache'

import {
  bookableDates,
  EXTEND_OPTIONS,
  karachiNow,
  chargerLabel,
  BUFFER_OPTIONS,
  DAYS_AHEAD_OPTIONS,
  DEFAULT_SLOT_RULES,
  formatClock,
  formatDateLabel,
  formatMinutes,
  MAX_LENGTH_OPTIONS,
  NOTICE_OPTIONS,
  formatSpan,
  HOLDING_STATUSES,
  isClockTime,
  isDateKey,
  MAX_BOOKING_FEE,
  MAX_BOOKING_MINUTES,
  MAX_PAYOUT_ACCOUNTS,
  MAX_PRICE_PER_KWH,
  MIN_BOOKING_MINUTES,
  PAYOUT_METHOD_LABEL,
  PAYOUT_METHODS,
  peakOverlap,
  planCharge,
  START_STEPS,
  startTimes,
  slotHasStarted,
  toClock,
  toMinutes,
  AT_CHARGER_STATUSES,
  BALANCE_METHODS,
  MAX_SESSION_KWH,
  minutesBetween,
  planTimedCharge,
  type BalanceMethod,
  type ChargePlan,
  type HostSettingsView,
  type PayoutAccountView,
  type PayoutMethod,
} from '@/lib/charger-host'
import {
  CHECK_IN_EARLY_MINUTES,
  confirmDeadline,
  driverCancelRefund,
  noShowAt,
  noShowRefund,
  parsePolicy,
  pktInstant,
  POLICY_KEYS,
  POLICY_LIMITS,
  type PolicyKey,
} from '@/lib/booking-policy'
import { isDown, isLiveStatus, NOT_REPORTED, STATUS_LABEL, type LiveStatus, type LiveView } from '@/lib/charger-status'
import { closedMinutesOn } from '@/lib/closures'
import { normalizeReference } from '@/lib/listing-application'
import { billFor, DEFAULT_PRICING, priceAt, type PricingExtras } from '@/lib/pricing'
import { isSampleListing } from '@/lib/sample-listings'
import { can, type PortalNeed, type TeamPermission } from '@/lib/team-permissions'
import type { OperatingHours } from '@/lib/types'
import { hoursOn, parseWeek } from '@/lib/weekly-hours'
import { checkText } from '@/lib/validate'

import { getVenuePolicy } from './booking-policy-store'
import { sweepBookings } from './booking-sweep'
import { newCheckInToken } from './booking-token'
import { lockKey, parseVenue, toInterval, venueOfBooking, venueWhere, type HeldInterval, type Venue } from './booking-core'
import { parseChargers, type ListingCharger } from './business-listing'
import { applyLiveStatusOne } from './live-status'
import { getBusinessAsStation, getStationById } from './queries'
import { getAdminActor } from './admin-access'
import { logAdminAction } from './audit'
import { prisma } from './client'
import { readPrivateFile } from './document-store'
import { getClosuresOnDate } from './closure-queries'
import { getHostSettings, getPayoutAccounts, getPricing } from './host-queries'
import { getPaymentAccounts } from './listing-fee'
import { loadListingAccess, loadListingFor, logActivity } from './portal-access'
import { checkLimits, retryMessage } from './rate-limit'
import { getSessionUserId } from './session'
import { recordSiteEvent } from './site-events'

/**
 * Running a listing: the host's side (charger status, price, booking rules,
 * payout accounts, deciding bookings) and the driver's side (seeing free slots,
 * booking one, cancelling it).
 *
 * Every export is a POST endpoint. Host actions re-read the session and check
 * the listing is theirs; driver actions act only as the signed-in account.
 * Nothing here trusts a price, a fee or a status from the browser.
 */

export interface HostResult {
  ok: boolean
  message?: string
}

const NOT_YOURS: HostResult = { ok: false, message: 'You do not have access to change this on this station.' }

/**
 * A listing the signed-in account may do `need` on — its own, or one it
 * operates with that permission (portal-access.ts). `userId` stays the
 * listing owner's: site events and notifications belong to the listing.
 */
async function loadOwnedListing(businessId: unknown, need: PortalNeed) {
  const found = await loadListingFor(businessId, need)
  if (!found) return null
  const { business, actor } = found
  return {
    id: business.id,
    userId: business.userId!,
    status: business.status,
    businessName: business.businessName,
    chargers: business.chargers,
    actor,
  }
}

function refreshListing(businessId: string): void {
  revalidatePath(`/station/${businessId}`)
  revalidatePath('/map')
  revalidatePath('/business/dashboard')
  revalidatePath('/business/chargers')
  revalidatePath('/business/bookings')
  revalidatePath('/business/profile')
  revalidatePath('/business/payouts')
}

// ─── Charger status ─────────────────────────────────────

/**
 * What this charger is doing right now — available, occupied, reserved,
 * offline or out of service — from the owner or an operator given
 * Availability. Written into the charger list with the time, compare-and-swap
 * on the column so it never overwrites a photo decision or charger edit made
 * a moment ago. (The "ports free" count beside it is setFreePorts.)
 */
export async function setChargerLiveStatus(businessId: string, chargerId: string, status: LiveStatus): Promise<HostResult> {
  if (!isLiveStatus(status)) return { ok: false, message: 'Choose a status.' }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const business = await loadOwnedListing(businessId, 'availability')
    if (!business) return NOT_YOURS

    const chargers = parseChargers(business.chargers)
    // A listing saved before chargers had ids gets them now, positionally —
    // nothing can refer to them yet, so this is the moment to fix them.
    const withIds = chargers.map((charger, index) => ({ ...charger, id: charger.id ?? `c-legacy-${index}` }))
    const index = withIds.findIndex((charger) => charger.id === chargerId)
    const target = withIds[index]
    if (!target) return { ok: false, message: 'That charger is no longer on this listing. Reload the page.' }

    const next: ListingCharger[] = withIds.map((charger) =>
      charger.id === chargerId ? { ...charger, liveStatus: status, liveStatusAt: new Date().toISOString() } : charger,
    )
    const written = await prisma.business.updateMany({
      where: { id: business.id, chargers: business.chargers },
      data: { chargers: JSON.stringify(next) },
    })
    if (written.count === 1) {
      await recordSiteEvent({
        userId: business.userId,
        type: 'business.charger.status',
        targetType: 'business',
        targetId: business.id,
        summary: (who) => `${who} marked a charger at ${business.businessName} as ${STATUS_LABEL[status].toLowerCase()}`,
      })
      await logActivity(business.id, business.actor, 'charger.status', `Marked ${chargerLabel(target, index)} as ${STATUS_LABEL[status].toLowerCase()}`)
      refreshListing(business.id)
      revalidatePath('/business/availability')
      return { ok: true }
    }
  }
  return { ok: false, message: 'This listing was being changed at the same moment. Try again.' }
}

/** The team sets the live status of a charger at one of its own stations. */
export async function setStationChargerLiveStatus(connectorId: string, status: LiveStatus): Promise<HostResult> {
  if (!isLiveStatus(status)) return { ok: false, message: 'Choose a status.' }
  const actor = await getAdminActor()
  if (!actor) return { ok: false, message: 'Your Super Admin session has expired. Sign in again and retry.' }
  const connector = await prisma.connector.findUnique({
    where: { id: String(connectorId ?? '') },
    select: { id: true, station: { select: { id: true, slug: true, name: true } } },
  })
  if (!connector) return { ok: false, message: 'That charger no longer exists. Reload the page.' }
  await prisma.connector.update({ where: { id: connector.id }, data: { liveStatus: status, liveStatusAt: new Date() } })
  await logAdminAction(actor, 'station.charger.status', 'station', connector.station.id, `${connector.station.name}: ${STATUS_LABEL[status]}`)
  revalidatePath(`/station/${connector.station.slug}`)
  revalidatePath('/map')
  revalidatePath(`/admin/stations/${connector.station.id}`)
  return { ok: true }
}

// ─── Price and booking rules ────────────────────────────

/**
 * Price, advance, start step and hours, checked the same way whoever sets
 * them — a partner for their listing or the team for a station.
 */
function checkBookingRules(
  input: HostSettingsView,
): { ok: true; value: HostSettingsView } | { ok: false; message: string } {
  const price = input?.pricePerKwh === null || input?.pricePerKwh === undefined ? null : Number(input.pricePerKwh)
  if (price !== null && (!Number.isInteger(price) || price < 1 || price > MAX_PRICE_PER_KWH)) {
    return { ok: false, message: `Enter the price per unit as whole rupees, between 1 and ${MAX_PRICE_PER_KWH}.` }
  }
  const bookingEnabled = input?.bookingEnabled === true
  const fee = Number(input?.bookingFee ?? 0)
  if (!Number.isInteger(fee) || fee < 0 || fee > MAX_BOOKING_FEE) {
    return { ok: false, message: `Enter the booking advance in whole rupees, up to ${MAX_BOOKING_FEE.toLocaleString()}.` }
  }
  const slotMinutes = Number(input?.slotMinutes)
  if (!(START_STEPS as readonly number[]).includes(slotMinutes)) return { ok: false, message: 'Choose how often bookings can start.' }
  if (!isClockTime(input?.openTime) || !isClockTime(input?.closeTime)) {
    return { ok: false, message: 'Enter opening and closing times.' }
  }
  if (toMinutes(input.closeTime) - toMinutes(input.openTime) < MIN_BOOKING_MINUTES) {
    return { ok: false, message: 'Closing time must be after opening time.' }
  }
  if (bookingEnabled) {
    if (price === null) return { ok: false, message: 'Set the price per unit before taking bookings.' }
    if (fee < 1) return { ok: false, message: 'Set the advance a driver pays to book a slot.' }
  }
  // The slot rules: one of the offered choices each, or the old fixed value
  // where a form that predates them sent nothing.
  const pick = (value: unknown, options: readonly number[], fallback: number) =>
    value === undefined ? fallback : options.includes(Number(value)) ? Number(value) : null
  const bufferMinutes = pick(input?.bufferMinutes, BUFFER_OPTIONS, DEFAULT_SLOT_RULES.bufferMinutes)
  // Same day only, for every listing (BOOKING_DAYS_AHEAD); whatever was sent is not a choice any more.
  const daysAhead = DAYS_AHEAD_OPTIONS[0]
  // A notice longer than a day no longer fits a same-day booking: it falls back to none.
  const minNoticeMinutes = pick(
    NOTICE_OPTIONS.includes(Number(input?.minNoticeMinutes) as (typeof NOTICE_OPTIONS)[number]) ? input?.minNoticeMinutes : undefined,
    NOTICE_OPTIONS,
    DEFAULT_SLOT_RULES.minNoticeMinutes,
  )
  const maxBookingMinutes = pick(input?.maxBookingMinutes, MAX_LENGTH_OPTIONS, DEFAULT_SLOT_RULES.maxBookingMinutes)
  if (bufferMinutes === null) return { ok: false, message: 'Choose the gap kept after each booking.' }
  if (minNoticeMinutes === null) return { ok: false, message: 'Choose how much notice a booking needs.' }
  if (maxBookingMinutes === null) return { ok: false, message: 'Choose the longest booking you take.' }
  // Policy overrides: each one empty (use the platform default) or inside its limits.
  const overrides = {} as Record<PolicyKey, number | null>
  for (const key of POLICY_KEYS) {
    const raw = input?.overrides?.[key]
    if (raw === null || raw === undefined || (raw as unknown) === '') {
      overrides[key] = null
      continue
    }
    const n = Number(raw)
    const { min, max, label, unit } = POLICY_LIMITS[key]
    if (!Number.isInteger(n) || n < min || n > max) {
      return { ok: false, message: `${label}: enter a whole number from ${min} to ${max} (${unit}), or leave it empty for the platform default.` }
    }
    overrides[key] = n
  }
  return {
    ok: true,
    value: {
      pricePerKwh: price,
      bookingEnabled,
      bookingFee: fee,
      slotMinutes,
      openTime: input.openTime,
      closeTime: input.closeTime,
      bufferMinutes,
      daysAhead,
      minNoticeMinutes,
      maxBookingMinutes,
      overrides,
    },
  }
}

/**
 * The form holds three things an owner may hand to different people: the
 * price and advance (pricing), when bookings start and whether they are taken
 * (slots), and the opening hours (schedule). Each changed field is checked
 * against the permission it belongs to, so an operator can save the parts
 * they were given without being able to touch the rest.
 */
const SETTING_GROUPS: { need: TeamPermission; label: string; fields: (keyof HostSettingsView)[] }[] = [
  { need: 'pricing', label: 'Pricing', fields: ['pricePerKwh', 'bookingFee'] },
  {
    need: 'slots',
    label: 'Booking rules',
    fields: ['bookingEnabled', 'slotMinutes', 'bufferMinutes', 'daysAhead', 'minNoticeMinutes', 'maxBookingMinutes'],
  },
  { need: 'schedule', label: 'Opening hours', fields: ['openTime', 'closeTime'] },
]

function describeSettingChanges(before: HostSettingsView, after: HostSettingsView): string[] {
  const rs = (value: number | null) => (value === null ? 'no price' : `Rs ${value.toLocaleString('en-PK')}`)
  const out: string[] = []
  if (before.pricePerKwh !== after.pricePerKwh) out.push(`price ${rs(before.pricePerKwh)} → ${rs(after.pricePerKwh)} per kWh`)
  if (before.bookingFee !== after.bookingFee) out.push(`advance ${rs(before.bookingFee)} → ${rs(after.bookingFee)}`)
  if (before.bookingEnabled !== after.bookingEnabled) out.push(after.bookingEnabled ? 'bookings turned on' : 'bookings turned off')
  if (before.slotMinutes !== after.slotMinutes) out.push(`bookings start every ${after.slotMinutes} min`)
  if (before.bufferMinutes !== after.bufferMinutes) out.push(`buffer ${formatMinutes(after.bufferMinutes).toLowerCase()}`)
  if (before.daysAhead !== after.daysAhead) out.push(`bookable ${after.daysAhead} day${after.daysAhead === 1 ? '' : 's'} ahead`)
  if (before.minNoticeMinutes !== after.minNoticeMinutes) out.push(`notice ${formatMinutes(after.minNoticeMinutes).toLowerCase()}`)
  if (before.maxBookingMinutes !== after.maxBookingMinutes) out.push(`longest booking ${formatMinutes(after.maxBookingMinutes)}`)
  if (before.openTime !== after.openTime || before.closeTime !== after.closeTime) {
    out.push(`hours ${after.openTime}–${after.closeTime}`)
  }
  return out
}

export async function saveHostSettings(businessId: string, input: HostSettingsView): Promise<HostResult> {
  const found = await loadListingAccess(businessId)
  if (!found || !SETTING_GROUPS.some((group) => can(found.access, group.need))) return NOT_YOURS
  const business = {
    id: found.business.id,
    userId: found.business.userId!,
    businessName: found.business.businessName,
    chargers: found.business.chargers,
    actor: found.actor,
  }

  const checked = checkBookingRules(input)
  if (!checked.ok) return checked

  const before = await getHostSettings(business.id)
  for (const group of SETTING_GROUPS) {
    const changed = group.fields.some((field) => before[field] !== checked.value[field])
    if (changed && !can(found.access, group.need)) {
      return { ok: false, message: `You can't change ${group.label.toLowerCase()} on this station. Ask the owner.` }
    }
  }
  // The cancellation and no-show rules are booking rules too.
  const policyChanged = POLICY_KEYS.some((key) => (before.overrides?.[key] ?? null) !== (checked.value.overrides?.[key] ?? null))
  if (policyChanged && !can(found.access, 'slots')) {
    return { ok: false, message: "You can't change the cancellation rules on this station. Ask the owner." }
  }
  if (checked.value.bookingEnabled) {
    const accounts = await prisma.payoutAccount.count({ where: { businessId: business.id } })
    if (accounts === 0) {
      return { ok: false, message: 'Add a payout account under Payout accounts first — that is where advances are paid.' }
    }
  }

  const { overrides, ...data } = checked.value
  await prisma.hostSettings.upsert({
    where: { businessId: business.id },
    create: { businessId: business.id, ...data, ...overrides },
    update: { ...data, ...overrides },
  })

  // A booking names its charger by id. Chargers saved before ids existed get
  // theirs now, the same positional ids the status buttons use.
  const chargers = parseChargers(business.chargers)
  if (chargers.some((charger) => !charger.id)) {
    await prisma.business.updateMany({
      where: { id: business.id, chargers: business.chargers },
      data: {
        chargers: JSON.stringify(chargers.map((charger, index) => ({ ...charger, id: charger.id ?? `c-legacy-${index}` }))),
      },
    })
  }

  const changes = describeSettingChanges(before, checked.value)
  if (policyChanged) changes.push('cancellation and no-show rules')
  if (changes.length > 0) {
    await logActivity(business.id, business.actor, 'settings.update', `Changed ${changes.join(', ')}`)
  }
  refreshListing(business.id)
  return { ok: true }
}

// ─── Payout accounts ────────────────────────────────────

/**
 * Adds or updates one payout account, with an optional QR code image. The QR
 * is shown to drivers who are booking, so it is read as a picture only.
 */
export async function savePayoutAccount(businessId: string, form: FormData): Promise<HostResult & { id?: string }> {
  // Owner only: whoever controls the payout account controls where a station's money goes.
  const business = await loadOwnedListing(businessId, 'payouts')
  if (!business) return NOT_YOURS

  const id = String(form.get('id') ?? '')
  const method = String(form.get('method') ?? '') as PayoutMethod
  if (!PAYOUT_METHODS.includes(method)) return { ok: false, message: 'Choose where you want to be paid.' }

  const title = checkText(form.get('accountTitle'), 'the account title', { max: 120, required: true })
  if (!title.ok) return title
  const number = String(form.get('accountNumber') ?? '').trim()
  if (method === 'bank') {
    if (!/^[A-Za-z0-9 -]{6,34}$/.test(number)) return { ok: false, message: 'Enter the bank account number.' }
  } else if (!/^03\d{2}-?\d{7}$/.test(number.replace(/\s/g, ''))) {
    return { ok: false, message: 'Enter the mobile account number, like 0300-1234567.' }
  }
  const provider = method === 'bank' ? checkText(form.get('provider'), 'the bank name', { max: 80, required: true }) : null
  if (provider && !provider.ok) return provider
  const ibanRaw = method === 'bank' ? String(form.get('iban') ?? '').replace(/\s/g, '').toUpperCase() : ''
  if (ibanRaw && !/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(ibanRaw)) {
    return { ok: false, message: 'That IBAN does not look right. A Pakistani IBAN is PK, 2 digits, 4 letters, 16 characters.' }
  }

  let qr: { qrMime: string; qrBytes: Uint8Array<ArrayBuffer> } | { qrMime: null; qrBytes: null } | null = null
  const file = form.get('qr')
  if (file instanceof File && file.size > 0) {
    const read = await readPrivateFile(file, { allowPdf: false })
    if (!read.ok) return { ok: false, message: read.message }
    qr = { qrMime: read.mimeType, qrBytes: new Uint8Array(read.bytes) }
  } else if (form.get('removeQr') === '1') {
    qr = { qrMime: null, qrBytes: null }
  }

  const fields = {
    method,
    provider: provider?.value ?? null,
    accountTitle: title.value,
    accountNumber: number,
    iban: ibanRaw || null,
    ...(qr ?? {}),
  }

  if (id) {
    const written = await prisma.payoutAccount.updateMany({ where: { id, businessId: business.id }, data: fields })
    if (written.count !== 1) return { ok: false, message: 'That account no longer exists. Reload the page.' }
    await logActivity(business.id, business.actor, 'payout.update', `Updated the ${PAYOUT_METHOD_LABEL[method]} payout account`)
    refreshListing(business.id)
    return { ok: true, id }
  }

  const count = await prisma.payoutAccount.count({ where: { businessId: business.id } })
  if (count >= MAX_PAYOUT_ACCOUNTS) {
    return { ok: false, message: `A listing can have up to ${MAX_PAYOUT_ACCOUNTS} payout accounts.` }
  }
  const newId = randomUUID()
  await prisma.payoutAccount.create({ data: { id: newId, businessId: business.id, ...fields } })
  await logActivity(business.id, business.actor, 'payout.add', `Added a ${PAYOUT_METHOD_LABEL[method]} payout account`)
  refreshListing(business.id)
  return { ok: true, id: newId }
}

export async function deletePayoutAccount(businessId: string, accountId: string): Promise<HostResult> {
  const business = await loadOwnedListing(businessId, 'payouts')
  if (!business) return NOT_YOURS

  const remaining = await prisma.payoutAccount.count({ where: { businessId: business.id, id: { not: accountId } } })
  const settings = await prisma.hostSettings.findUnique({ where: { businessId: business.id }, select: { bookingEnabled: true } })
  if (remaining === 0 && settings?.bookingEnabled) {
    return { ok: false, message: 'Bookings are on and this is your only payout account. Turn bookings off first, or add another account.' }
  }
  const removed = await prisma.payoutAccount.deleteMany({ where: { id: accountId, businessId: business.id } })
  if (removed.count > 0) await logActivity(business.id, business.actor, 'payout.remove', 'Removed a payout account')
  refreshListing(business.id)
  return { ok: true }
}

// ─── Host: deciding bookings ────────────────────────────

/**
 * Confirm once the advance is in your account; decline with a reason when it
 * is not, or the slot cannot be honoured. The driver reads the reason.
 */
export async function decideBooking(
  bookingId: string,
  decision: 'confirmed' | 'declined',
  note?: string,
): Promise<HostResult> {
  if (decision !== 'confirmed' && decision !== 'declined') return { ok: false, message: 'Choose a decision.' }
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage bookings.' }

  // A request past its confirm-by time has already lapsed; settle it first.
  await sweepBookings()
  const booking = await prisma.chargerBooking.findUnique({
    where: { id: String(bookingId ?? '') },
    select: { id: true, status: true, fee: true, cancelledBy: true, stationId: true, businessId: true, date: true, startTime: true, chargerLabel: true },
  })
  if (!booking) return { ok: false, message: 'That booking no longer exists.' }
  // A partner listing's bookings are decided by its owner or an operator they
  // gave Bookings to; a station's by the plugpk team, re-checked here.
  const actor = booking.stationId ? await getAdminActor() : null
  const host = booking.businessId ? await loadListingFor(booking.businessId, 'bookings') : null
  const allowed = booking.stationId ? actor !== null : host !== null
  if (!allowed) return { ok: false, message: 'That booking is not yours to decide.' }
  if (booking.status === 'cancelled') {
    return {
      ok: false,
      message: booking.cancelledBy === 'system' ? 'This request was not confirmed in time, so it was cancelled and refunded.' : 'This booking has been cancelled.',
    }
  }
  if (booking.status !== 'pending') return { ok: false, message: 'This booking has already been decided.' }

  const hostNote = typeof note === 'string' ? note.trim().slice(0, 300) : ''
  if (decision === 'declined' && !hostNote) {
    return { ok: false, message: 'Tell the driver why — for example, the advance did not arrive.' }
  }

  // Declining is cancelling by the host: the whole advance is owed back.
  const written = await prisma.chargerBooking.updateMany({
    where: { id: booking.id, status: 'pending' },
    data:
      decision === 'confirmed'
        ? { status: 'confirmed', hostNote: hostNote || null, decidedAt: new Date() }
        : { status: 'cancelled', cancelledBy: 'host', refundDue: booking.fee, hostNote, decidedAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'This booking changed a moment ago. Reload the page.' }
  if (actor) {
    await logAdminAction(actor, `booking.${decision === 'confirmed' ? 'confirm' : 'decline'}`, 'station', booking.stationId, hostNote || undefined)
  }
  if (host) {
    await logActivity(
      host.business.id,
      host.actor,
      `booking.${decision === 'confirmed' ? 'confirm' : 'decline'}`,
      `${decision === 'confirmed' ? 'Confirmed' : 'Declined'} the ${formatClock(booking.startTime)} booking on ${formatDateLabel(booking.date)} (${booking.chargerLabel})${hostNote && decision === 'declined' ? `: ${hostNote}` : ''}`,
    )
  }
  revalidatePath('/business/bookings')
  revalidatePath('/admin/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true }
}

// ─── Operator: booking rules for a station ──────────────

/**
 * The plugpk team turns bookings on for one of its own stations and sets the
 * price, advance and hours. Same rules as a host's, except the advance is paid
 * to plugpk's accounts, so at least one must be configured.
 */
export async function saveStationBookingSettings(
  stationId: string,
  input: HostSettingsView,
): Promise<HostResult> {
  const actor = await getAdminActor()
  if (!actor) return { ok: false, message: 'Your Super Admin session has expired. Sign in again and retry.' }
  const station = await prisma.station.findUnique({ where: { id: String(stationId ?? '') }, select: { id: true, slug: true, name: true } })
  if (!station) return { ok: false, message: 'That station no longer exists.' }
  if (input?.bookingEnabled && isSampleListing(station.id)) {
    return { ok: false, message: 'This is a sample listing, not a real site, so it cannot take bookings.' }
  }

  const checked = checkBookingRules(input)
  if (!checked.ok) return checked
  if (checked.value.bookingEnabled && getPaymentAccounts().length === 0) {
    return { ok: false, message: 'Set a plugpk payment account (PAYMENT_* in the environment) before taking bookings.' }
  }

  const { overrides, ...rules } = checked.value
  await prisma.stationBookingSettings.upsert({
    where: { stationId: station.id },
    create: { stationId: station.id, ...rules, ...overrides },
    update: { ...rules, ...overrides },
  })
  await logAdminAction(
    actor,
    'station.bookings',
    'station',
    station.id,
    `${station.name}: bookings ${checked.value.bookingEnabled ? `on, PKR ${checked.value.bookingFee} advance` : 'off'}`,
  )
  revalidatePath(`/station/${station.slug}`)
  revalidatePath('/map')
  revalidatePath(`/admin/stations/${station.id}`)
  return { ok: true }
}

// ─── Driver: availability and booking ───────────────────

export interface BookableCharger {
  id: string
  label: string
  connectorType: string
  maxPowerKw: number
  /** How many cars it can charge at the same time. */
  ports: number
  bookable: boolean
  /** Its status now, as drivers see it on the station page. */
  live: LiveView
}

export interface StartOption {
  start: string
  end: string
  /** Ports still free for the whole of this booking. */
  portsLeft: number
}

export interface Availability {
  ok: boolean
  message?: string
  chargers: BookableCharger[]
  /** Only when a charger and duration were asked about. */
  starts: StartOption[]
  closeTime: string
}

const NO_AVAILABILITY = (message: string): Availability => ({ ok: false, message, chargers: [], starts: [], closeTime: '' })


/**
 * Where a booking is made: a partner listing (hosted by its owner) or an
 * operator station (hosted by the plugpk team). Sent from the browser as
 * "business:<id>" or "station:<id>"; a bare id is a partner listing.
 */
/**
 * plugpk's own accounts (PAYMENT_* in the environment — the same ones the
 * listing fee is paid into), in the shape the booking panel shows. Stations
 * are hosted by the team, so their advances go here.
 */
function plugpkAccounts(): PayoutAccountView[] {
  return getPaymentAccounts().map((account) => ({
    id: `plugpk-${account.method}`,
    method: account.method,
    provider: account.method === 'bank' ? account.provider : null,
    accountTitle: account.accountTitle,
    accountNumber: account.accountNumber,
    iban: account.iban,
    hasQr: false,
  }))
}

/** The booking rows of this venue, for a Prisma where clause. */

interface BookableVenue {
  name: string
  /** The host's account; null for a station, which plugpk hosts. */
  ownerUserId: string | null
  settings: HostSettingsView
  /** The listing's week, when its host has set one; bookings then follow each day's hours. */
  weeklyHours: OperatingHours | null
  /** Time-of-day prices, minimum charge, overstay fee (src/lib/pricing.ts). */
  pricing: PricingExtras
  chargers: BookableCharger[]
  accounts: PayoutAccountView[]
}

/**
 * A venue's bookable chargers and where its advance is paid, or null when it
 * takes no bookings. A station is bookable only when the team has turned
 * bookings on, it is a real site (not a sample listing), and plugpk has an
 * account configured to be paid into.
 */
/** Each charger's status now, by id, from the same view the station page shows. */
async function liveById(venue: Venue): Promise<Map<string, LiveView>> {
  try {
    const station = venue.kind === 'station' ? await getStationById(venue.id) : await getBusinessAsStation(venue.id)
    if (!station) return new Map()
    const live = await applyLiveStatusOne(station)
    return new Map(live.connectors.map((connector) => [connector.id, connector.live ?? NOT_REPORTED]))
  } catch (error) {
    console.error('[booking] could not read charger status', venue, error)
    return new Map()
  }
}

async function loadBookableVenue(venue: Venue): Promise<BookableVenue | null> {
  if (venue.kind === 'station') {
    if (isSampleListing(venue.id)) return null
    const station = await prisma.station.findUnique({
      where: { id: venue.id },
      select: { name: true, connectors: { orderBy: { id: 'asc' } }, bookingSettings: true },
    })
    const settings = station?.bookingSettings
    if (!station || !settings?.bookingEnabled || settings.bookingFee < 1) return null
    const accounts = plugpkAccounts()
    if (accounts.length === 0) return null
    return {
      name: station.name,
      ownerUserId: null,
      weeklyHours: null,
      pricing: DEFAULT_PRICING,
      settings: {
        pricePerKwh: settings.pricePerKwh,
        bookingEnabled: settings.bookingEnabled,
        bookingFee: settings.bookingFee,
        slotMinutes: settings.slotMinutes,
        openTime: settings.openTime,
        closeTime: settings.closeTime,
        bufferMinutes: settings.bufferMinutes,
        daysAhead: settings.daysAhead,
        minNoticeMinutes: settings.minNoticeMinutes,
        maxBookingMinutes: settings.maxBookingMinutes,
      },
      accounts,
      chargers: await (async () => {
        const live = await liveById(venue)
        return station.connectors.map((connector, index) => {
          const status = live.get(connector.id) ?? NOT_REPORTED
          return {
            id: connector.id,
            label: chargerLabel({ connectorType: connector.type, maxPowerKw: connector.maxPowerKw }, index),
            connectorType: connector.type,
            maxPowerKw: connector.maxPowerKw,
            ports: Math.max(1, connector.ports || 1),
            live: status,
            bookable: connector.status !== 'offline' && !isDown(status.status) && connector.maxPowerKw > 0,
          }
        })
      })(),
    }
  }

  const business = await prisma.business.findUnique({
    where: { id: venue.id },
    select: { status: true, chargers: true, userId: true, businessName: true, weeklyHours: true },
  })
  if (!business || business.status !== 'approved') return null
  const settings = await getHostSettings(venue.id)
  if (!settings.bookingEnabled || settings.bookingFee < 1) return null
  const accounts = await getPayoutAccounts(venue.id)
  if (accounts.length === 0) return null

  const live = await liveById(venue)
  const chargers: BookableCharger[] = parseChargers(business.chargers)
    .map((charger, index) => ({ charger, index }))
    .filter(({ charger }) => charger.id)
    .map(({ charger, index }) => {
      const status = live.get(charger.id as string) ?? NOT_REPORTED
      return {
        id: charger.id as string,
        label: chargerLabel(charger, index),
        connectorType: charger.connectorType,
        maxPowerKw: charger.maxPowerKw,
        ports: Math.max(1, charger.ports || 1),
        live: status,
        // A charger reported offline or out of service — or every charger
        // while the station is closed — cannot be booked.
        bookable: !isDown(status.status) && charger.maxPowerKw > 0,
      }
    })
  return {
    name: business.businessName,
    ownerUserId: business.userId,
    settings,
    weeklyHours: parseWeek(business.weeklyHours),
    pricing: await getPricing(venue.id),
    chargers,
    accounts,
  }
}

/**
 * The booking rules on one day: the listing's own hours for that weekday when
 * its host has set a week, otherwise the single daily window. Null when the
 * listing is closed all that day.
 */
function settingsOn(listing: BookableVenue, date: string): HostSettingsView | null {
  if (!listing.weeklyHours) return listing.settings
  const hours = hoursOn(listing.weeklyHours, date)
  return hours ? { ...listing.settings, ...hours } : null
}

/**
 * The host's buffer, applied to the held side of an overlap check: each
 * booking keeps its port for `buffer` minutes after it ends. The candidate is
 * padded the same way (see fittingStarts), so the gap holds whichever of two
 * bookings comes first.
 */
function padded(held: HeldInterval[], buffer: number): HeldInterval[] {
  return buffer > 0 ? held.map((interval) => ({ start: interval.start, end: interval.end + buffer })) : held
}

/**
 * Every start time on this day where a booking of `minutes` fits on this
 * charger: inside opening hours, at least the host's notice away, and with a
 * port free for the whole of it plus the host's buffer. A charger with two
 * ports can take two overlapping bookings; the third is refused for every
 * minute the first two share.
 */
function fittingStarts(
  settings: HostSettingsView,
  date: string,
  minutes: number,
  ports: number,
  held: HeldInterval[],
  mine: HeldInterval[],
): StartOption[] {
  const close = toMinutes(settings.closeTime)
  const buffer = settings.bufferMinutes
  const taken = padded(held, buffer)
  const options: StartOption[] = []
  for (const start of startTimes(settings)) {
    const from = toMinutes(start)
    const to = from + minutes
    if (to > close) break
    if (slotHasStarted(date, start, undefined, settings.minNoticeMinutes)) continue
    // One driver, one car: never two of their own bookings at the same time.
    if (peakOverlap(mine, from, to) > 0) continue
    const busy = peakOverlap(taken, from, to + buffer)
    if (busy >= ports) continue
    options.push({ start, end: toClock(to), portsLeft: ports - busy })
  }
  return options
}

/**
 * The times on this day a partner listing is closed — shut from the portal, a
 * holiday or a maintenance window — each repeated once per port, so the same
 * overlap check that stops a charger being double-booked treats a closure as
 * every port taken. A station hosted by plugpk has no closures.
 */
async function closedIntervals(venue: Venue, date: string, ports: number): Promise<HeldInterval[]> {
  if (venue.kind !== 'business') return []
  const spans = closedMinutesOn(date, await getClosuresOnDate(venue.id, date))
  return spans.flatMap((span) => Array.from({ length: ports }, () => span))
}

/**
 * The chargers a listing takes bookings on and, once a charger and a duration
 * are chosen, every start time that fits. Public; when the visitor is signed
 * in, times that would clash with their own bookings here are left out too.
 */
export async function getAvailability(
  venueRef: string,
  date: string,
  plan?: {
    chargerId: string
    minutes: number
    /**
     * A booking of the signed-in driver's that is being moved: its own time is
     * left out, so it can shift into a window that overlaps where it is now.
     */
    excludeBookingId?: string
  },
): Promise<Availability> {
  const venue = parseVenue(venueRef)
  if (!venue || !isDateKey(date)) return NO_AVAILABILITY('Choose a date.')

  // Lapsed requests and no-shows release their time before free times are worked out.
  await sweepBookings()
  const listing = await loadBookableVenue(venue)
  if (!listing) return NO_AVAILABILITY('This charger is not taking bookings.')
  const { maxBookingMinutes } = listing.settings
  if (!bookableDates().includes(date)) return NO_AVAILABILITY('Bookings are for today only.')
  const day = settingsOn(listing, date)
  if (!day) return { ok: true, message: 'The station is closed on this day.', chargers: listing.chargers, starts: [], closeTime: '' }
  const base = { ok: true, chargers: listing.chargers, starts: [], closeTime: day.closeTime }
  if (!plan) return base

  const charger = listing.chargers.find((item) => item.id === plan.chargerId)
  const minutes = Number(plan.minutes)
  if (!charger?.bookable || !Number.isInteger(minutes) || minutes < MIN_BOOKING_MINUTES || minutes > MAX_BOOKING_MINUTES) {
    return base
  }
  if (minutes > maxBookingMinutes) {
    return {
      ...base,
      message: `Bookings here can last up to ${formatMinutes(maxBookingMinutes)}. Choose a lower target charge or a faster charger.`,
    }
  }

  const userId = await getSessionUserId()
  let exclude: { id?: { not: string } } = {}
  if (userId && typeof plan.excludeBookingId === 'string' && plan.excludeBookingId) {
    const own = await prisma.chargerBooking.findFirst({ where: { id: plan.excludeBookingId, userId }, select: { id: true } })
    if (own) exclude = { id: { not: own.id } }
  }
  const [held, mine, closed] = await Promise.all([
    prisma.chargerBooking.findMany({
      where: { chargerId: charger.id, ...venueWhere(venue), date, status: { in: HOLDING_STATUSES }, ...exclude },
      select: { startTime: true, endTime: true },
    }),
    userId
      ? prisma.chargerBooking.findMany({
          where: { userId, ...venueWhere(venue), date, status: { in: HOLDING_STATUSES }, ...exclude },
          select: { startTime: true, endTime: true },
        })
      : Promise.resolve([]),
    closedIntervals(venue, date, charger.ports),
  ])

  return {
    ...base,
    starts: fittingStarts(
      day,
      date,
      minutes,
      charger.ports,
      [...held.map(toInterval), ...closed],
      mine.map(toInterval),
    ),
  }
}

/**
 * Books a charger for as long as the driver's charge needs.
 *
 * The duration is worked out here, from the car and the charge levels the
 * driver gave — the same arithmetic the panel showed them — so a booking can
 * never be stretched or squeezed by editing the request.
 *
 * Every booking on one charger on one day goes through a single advisory lock.
 * Inside it the overlap check and the insert happen together, so however many
 * drivers press Book at the same moment, a charger never holds more cars at
 * once than it has ports.
 */
export async function createBooking(form: FormData): Promise<HostResult & { bookingId?: string }> {
  if (!BOOKINGS_LIVE) return { ok: false, message: BOOKINGS_OFF_MESSAGE }
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to book a slot.' }

  const venue = parseVenue(form.get('venue') ?? form.get('businessId'))
  if (!venue) return { ok: false, message: 'This charger is not taking bookings.' }
  const chargerId = String(form.get('chargerId') ?? '')
  const date = String(form.get('date') ?? '')
  const start = String(form.get('start') ?? '')
  const accountId = String(form.get('payoutAccountId') ?? '')
  if (!isDateKey(date)) return { ok: false, message: 'Choose a day.' }
  if (!isClockTime(start)) return { ok: false, message: 'Choose a start time.' }

  await sweepBookings()
  const listing = await loadBookableVenue(venue)
  if (!listing) return { ok: false, message: 'This charger is not taking bookings.' }
  if (!bookableDates().includes(date)) return { ok: false, message: 'Bookings are for today only. Book on the day you travel.' }
  if (listing.ownerUserId === userId) return { ok: false, message: 'You cannot book a slot on your own listing.' }
  const charger = listing.chargers.find((item) => item.id === chargerId)
  if (!charger) return { ok: false, message: 'Choose a charger.' }
  if (!charger.bookable) return { ok: false, message: 'That charger is not working right now. Choose another.' }

  // The car: from the catalogue, or a battery size the driver typed.
  const carSlug = String(form.get('carSlug') ?? '')
  let car: { name: string; batteryKwh: number | null; acKw: number | null; dcKw: number | null }
  if (carSlug) {
    const row = await prisma.car.findUnique({
      where: { slug: carSlug },
      select: { fullName: true, batteryCapacity: true, acCharging: true, dcCharging: true },
    })
    if (!row?.batteryCapacity) return { ok: false, message: 'Choose your car again — that one has no battery size on record.' }
    car = { name: row.fullName, batteryKwh: row.batteryCapacity, acKw: row.acCharging, dcKw: row.dcCharging }
  } else {
    const battery = Number(form.get('batteryKwh'))
    if (!Number.isFinite(battery) || battery < 5 || battery > 250) {
      return { ok: false, message: 'Enter your battery size in kWh, between 5 and 250.' }
    }
    const typed = checkText(form.get('carName'), 'your car', { max: 80 })
    car = { name: (typed.ok && typed.value) || `Car with ${battery} kWh battery`, batteryKwh: battery, acKw: null, dcKw: null }
  }

  // By charge level (the panel's default) or by a time the driver chose.
  // Either way the duration is worked out here, never taken from the request.
  const timed = form.get('mode') === 'time'
  const plan: ChargePlan = timed
    ? planTimedCharge({ ...car, minutes: Number(form.get('minutes')), connectorType: charger.connectorType, chargerKw: charger.maxPowerKw })
    : planCharge({
        ...car,
        connectorType: charger.connectorType,
        chargerKw: charger.maxPowerKw,
        fromPct: Number(form.get('fromPct')),
        toPct: Number(form.get('toPct')),
      })
  if (!plan.ok) return { ok: false, message: plan.message }

  const from = toMinutes(start)
  const to = from + plan.minutes
  const settings = settingsOn(listing, date)
  if (!settings) return { ok: false, message: 'The station is closed on that day. Choose another.' }
  if (!startTimes(settings).includes(start) || from < toMinutes(settings.openTime)) {
    return { ok: false, message: 'Choose one of the start times shown.' }
  }
  if (to > toMinutes(settings.closeTime)) {
    return { ok: false, message: `This charge needs ${formatSpan(plan.minutes)} and would run past closing. Choose an earlier time.` }
  }
  if (plan.minutes > settings.maxBookingMinutes) {
    return { ok: false, message: `Bookings here can last up to ${formatMinutes(settings.maxBookingMinutes)}. Choose a lower target charge.` }
  }
  if (slotHasStarted(date, start)) return { ok: false, message: 'That time has already passed. Choose a later one.' }
  if (slotHasStarted(date, start, undefined, settings.minNoticeMinutes)) {
    return { ok: false, message: `Bookings here need at least ${formatMinutes(settings.minNoticeMinutes).toLowerCase()} notice. Choose a later time.` }
  }

  const account = listing.accounts.find((item) => item.id === accountId)
  if (!account) return { ok: false, message: 'Choose the account you paid the advance into.' }

  const payerName = checkText(form.get('payerName'), 'the name on the account you paid from', { max: 120, required: true })
  if (!payerName.ok) return payerName
  const reference = normalizeReference(form.get('reference'))
  if (!reference) return { ok: false, message: 'Enter the transaction ID exactly as it appears on your receipt.' }

  const receipt = await readPrivateFile(form.get('file'), { allowPdf: true })
  if (!receipt.ok) return { ok: false, message: receipt.message === 'Choose a file to upload.' ? 'Upload your payment receipt.' : receipt.message }

  const limit = await checkLimits([{ key: `booking:user:${userId}`, limit: 10, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many bookings') }

  const id = randomUUID()
  const endTime = toClock(to)
  const closed = await closedIntervals(venue, date, 1)
  // The rules this booking is made under, kept with it so later changes never
  // alter a booking already paid for.
  const policy = await getVenuePolicy(venue)
  const createdAt = new Date()

  const outcome = await prisma.$transaction(async (tx) => {
    // One lock per charger per day: bookings cannot cross midnight, so every
    // booking that could overlap this one waits on the same key.
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey(venue, chargerId, date)}))::text`

    const [held, mine] = await Promise.all([
      tx.chargerBooking.findMany({
        where: { ...venueWhere(venue), chargerId, date, status: { in: HOLDING_STATUSES } },
        select: { startTime: true, endTime: true },
      }),
      tx.chargerBooking.findMany({
        where: { userId, ...venueWhere(venue), date, status: { in: HOLDING_STATUSES } },
        select: { startTime: true, endTime: true },
      }),
    ])
    if (peakOverlap(closed, from, to) > 0) return 'closed' as const
    if (peakOverlap(mine.map(toInterval), from, to) > 0) return 'mine' as const
    // The host's buffer: every booking keeps its port that much longer, this one included.
    const buffer = settings.bufferMinutes
    if (peakOverlap(padded(held.map(toInterval), buffer), from, to + buffer) >= charger.ports) return 'full' as const

    await tx.chargerBooking.create({
      data: {
        id,
        ...venueWhere(venue),
        chargerId,
        chargerLabel: charger.label,
        userId,
        date,
        startTime: start,
        endTime,
        fee: settings.bookingFee,
        // The price for this slot — a time-of-day price or a scheduled change — and the terms beside it.
        pricePerKwh: priceAt(settings.pricePerKwh, listing.pricing, date, start),
        minimumCharge: listing.pricing.minimumCharge || null,
        idleFeePerMinute: listing.pricing.idleFeePerMinute || null,
        payMethod: account.method,
        payerName: payerName.value,
        reference,
        receiptMime: receipt.mimeType,
        receiptBytes: new Uint8Array(receipt.bytes),
        vehicle: car.name.slice(0, 80),
        // A timed booking has no charge levels, and its energy is only an upper
        // bound, so neither is stored as if it were the plan.
        fromPct: timed ? null : Number(form.get('fromPct')),
        toPct: timed ? null : Number(form.get('toPct')),
        energyKwh: timed ? null : plan.energyKwh,
        durationMinutes: plan.minutes,
        createdAt,
        policy: JSON.stringify(policy),
        confirmBy: confirmDeadline(policy, createdAt, date, start),
        checkInToken: newCheckInToken(),
      },
    })
    return 'booked' as const
  })

  if (outcome === 'closed') {
    return { ok: false, message: 'The station is closed for part of that time. Choose another day or time.' }
  }
  if (outcome === 'mine') {
    return { ok: false, message: 'You already have a booking here that overlaps this time.' }
  }
  if (outcome === 'full') {
    return { ok: false, message: 'Someone booked this charger for part of that time a moment ago. Choose another start time.' }
  }

  await recordSiteEvent({
    userId,
    type: 'booking.create',
    targetType: venue.kind,
    targetId: venue.id,
    summary: (who) => `${who} booked ${date} ${start}–${endTime} at ${listing.name}`,
  })
  revalidatePath('/business/bookings')
  revalidatePath('/admin/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true, bookingId: id }
}

/**
 * A driver gives up their slot. What comes back follows the booking's own
 * policy: a request not yet confirmed, or a cancellation inside the free
 * window, gets the whole advance; a later one the share the host does not keep.
 */
export async function cancelMyBooking(bookingId: string): Promise<HostResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage your bookings.' }
  await sweepBookings()
  const booking = await prisma.chargerBooking.findUnique({
    where: { id: String(bookingId ?? '') },
    select: { id: true, userId: true, status: true, date: true, startTime: true, fee: true, policy: true },
  })
  if (!booking || booking.userId !== userId) return { ok: false, message: 'That booking is not yours.' }
  // A car already on the charger has nothing left to cancel.
  if (booking.status !== 'pending' && booking.status !== 'confirmed') return { ok: false, message: 'This booking is no longer active.' }
  if (slotHasStarted(booking.date, booking.startTime)) return { ok: false, message: 'This slot has already started.' }

  const { refund } = driverCancelRefund({ status: booking.status, fee: booking.fee, policy: parsePolicy(booking.policy), date: booking.date, startTime: booking.startTime })
  const written = await prisma.chargerBooking.updateMany({
    where: { id: booking.id, status: booking.status },
    data: { status: 'cancelled', cancelledBy: 'driver', refundDue: refund, decidedAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'This booking changed a moment ago. Reload the page.' }
  // A change request about a booking that is gone has nothing left to ask.
  await prisma.stationRequest.updateMany({ where: { bookingId: booking.id, status: 'open' }, data: { status: 'declined', reply: 'The booking was cancelled.', answeredAt: new Date() } })
  revalidatePath('/business/bookings')
  revalidatePath('/admin/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true }
}

// ─── Host: running bookings after they are made ─────────
//
// Moving, extending and cancelling a booking, and following it live — the
// car arrived, it left, it never came. For a partner listing's owner and for
// operators given Bookings (portal-access.ts); every action re-checks that on
// the server and writes to the activity log. A moved or extended booking is
// held to the same rules as a new one: opening hours, closures, the host's
// buffer and the charger's ports, inside the same per-charger lock.

const MANAGED_SELECT = {
  id: true,
  businessId: true,
  stationId: true,
  chargerId: true,
  chargerLabel: true,
  userId: true,
  date: true,
  startTime: true,
  endTime: true,
  status: true,
  durationMinutes: true,
  fee: true,
  policy: true,
  pricePerKwh: true,
  minimumCharge: true,
  idleFeePerMinute: true,
  invoiceNo: true,
  refundDue: true,
  refundSentAt: true,
  chargingStartedAt: true,
} as const

/**
 * A booking the signed-in account may manage: on a partner listing, its
 * owner or an operator given Bookings; at one of the team's own stations, a
 * Super Admin. `host.business` is null for a station.
 */
async function loadManagedBooking(bookingId: unknown) {
  if (typeof bookingId !== 'string' || !bookingId || bookingId.length > 64) return null
  const booking = await prisma.chargerBooking.findUnique({ where: { id: bookingId }, select: MANAGED_SELECT })
  if (!booking) return null
  if (booking.businessId) {
    const host = await loadListingFor(booking.businessId, 'bookings')
    if (!host) return null
    return { booking, host: { business: { id: host.business.id } as { id: string } | null, actor: host.actor, admin: null } }
  }
  if (booking.stationId) {
    const admin = await getAdminActor()
    if (!admin) return null
    return { booking, host: { business: null as { id: string } | null, actor: { id: admin.id, name: admin.name, role: 'owner' as const }, admin } }
  }
  return null
}

type Managed = NonNullable<Awaited<ReturnType<typeof loadManagedBooking>>>

/** Writes to the listing's activity log, or — for a station — the Super Admin audit log. */
async function logBooking(found: Managed, action: string, summary: string): Promise<void> {
  if (found.host.business) await logActivity(found.host.business.id, found.host.actor, action, summary)
  else if (found.host.admin) await logAdminAction(found.host.admin, action, 'station', found.booking.stationId, summary)
}

type ManagedBooking = NonNullable<Awaited<ReturnType<typeof loadManagedBooking>>>['booking']

const NOT_MANAGED: HostResult = { ok: false, message: 'That booking is not yours to manage.' }

/**
 * What a booking can be moved within on a given day: the day's hours, its
 * charger's ports, and everything else holding that charger — closures, other
 * bookings with the host's buffer — but not the booking itself. Whether
 * bookings are switched on does not matter here: a host can still move one
 * they already took.
 */
async function rulesForMove(booking: ManagedBooking, date: string, chargerId = booking.chargerId) {
  if (booking.stationId) {
    const station = await prisma.station.findUnique({
      where: { id: booking.stationId },
      select: { bookingSettings: true, connectors: { select: { id: true, ports: true, type: true, maxPowerKw: true }, orderBy: { id: 'asc' } } },
    })
    const row = station?.bookingSettings
    if (!station || !row) return null
    const settings: HostSettingsView = {
      pricePerKwh: row.pricePerKwh,
      bookingEnabled: row.bookingEnabled,
      bookingFee: row.bookingFee,
      slotMinutes: row.slotMinutes,
      openTime: row.openTime,
      closeTime: row.closeTime,
      bufferMinutes: row.bufferMinutes,
      daysAhead: row.daysAhead,
      minNoticeMinutes: row.minNoticeMinutes,
      maxBookingMinutes: row.maxBookingMinutes,
    }
    const index = station.connectors.findIndex((item) => item.id === chargerId)
    const connector = station.connectors[index]
    if (!connector) return null
    return {
      settings,
      day: settings,
      ports: Math.max(1, connector.ports || 1),
      label: chargerLabel({ connectorType: connector.type, maxPowerKw: connector.maxPowerKw }, index),
    }
  }
  const business = await prisma.business.findUnique({
    where: { id: booking.businessId! },
    select: { chargers: true, weeklyHours: true },
  })
  if (!business) return null
  const settings = await getHostSettings(booking.businessId!)
  const week = parseWeek(business.weeklyHours)
  const hours = week ? hoursOn(week, date) : { openTime: settings.openTime, closeTime: settings.closeTime }
  const list = parseChargers(business.chargers).map((item, index) => ({ ...item, id: item.id ?? `c-legacy-${index}` }))
  const index = list.findIndex((item) => item.id === chargerId)
  const charger = list[index]
  if (!charger) return null
  return {
    settings,
    day: hours ? { ...settings, ...hours } : null,
    ports: Math.max(1, charger.ports || 1),
    label: chargerLabel(charger, index),
  }
}

/** Minutes the booking lasts — what a move keeps the same. */
const lengthOf = (booking: { startTime: string; endTime: string; durationMinutes: number | null }) =>
  booking.durationMinutes ?? toMinutes(booking.endTime) - toMinutes(booking.startTime)

/** Other bookings holding this charger on that day, the closures, both as intervals. */
async function heldExcept(
  booking: ManagedBooking,
  date: string,
  ports: number,
  tx: Pick<typeof prisma, 'chargerBooking'> = prisma,
  chargerId = booking.chargerId,
) {
  const venue = venueOfBooking(booking)!
  const [rows, closed] = await Promise.all([
    tx.chargerBooking.findMany({
      where: { ...venueWhere(venue), chargerId, date, status: { in: HOLDING_STATUSES }, id: { not: booking.id } },
      select: { startTime: true, endTime: true },
    }),
    closedIntervals(venue, date, ports),
  ])
  return { taken: rows.map(toInterval), closed }
}

/** The start times a booking could be moved to on this day. */
export async function getRescheduleOptions(
  bookingId: string,
  date: string,
): Promise<{ ok: boolean; message?: string; starts: StartOption[] }> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return { ...NOT_MANAGED, starts: [] }
  const { booking } = found
  if (booking.status !== 'pending' && booking.status !== 'confirmed') {
    return { ok: false, message: 'Only a booking that has not started can be moved.', starts: [] }
  }
  if (!isDateKey(date) || !bookableDates().includes(date)) return { ok: false, message: 'A booking can only be moved to another time today.', starts: [] }
  const rules = await rulesForMove(booking, date)
  if (!rules) return { ok: false, message: 'That station no longer exists.', starts: [] }
  if (!rules.day) return { ok: true, message: 'The station is closed on this day.', starts: [] }
  const { taken, closed } = await heldExcept(booking, date, rules.ports)
  const minutes = lengthOf(booking)
  // The same buffer on both sides that moveBooking applies; a host moving a
  // booking is not held to the driver's minimum notice.
  const starts = fittingStarts({ ...rules.day, minNoticeMinutes: 0 }, date, minutes, rules.ports, [...taken, ...closed], []).filter(
    (option) => !(date === booking.date && option.start === booking.startTime),
  )
  return { ok: true, starts }
}

/**
 * Moves a booking to another time on the same charger, keeping its length.
 * The check and the write happen inside the same per-charger, per-day lock a
 * new booking takes, so a move can never land on a slot someone has just
 * booked. The driver sees the new time and the old one.
 */
async function moveBooking(
  booking: ManagedBooking,
  date: string,
  start: string,
  note: string,
  chargerId = booking.chargerId,
): Promise<HostResult> {
  if (!isDateKey(date) || !isClockTime(start)) return { ok: false, message: 'Choose a day and a start time.' }
  if (booking.status !== 'pending' && booking.status !== 'confirmed') return { ok: false, message: 'Only a booking that has not started can be moved.' }
  if (slotHasStarted(date, start)) return { ok: false, message: 'That time has already passed.' }
  const rules = await rulesForMove(booking, date, chargerId)
  if (!rules) return { ok: false, message: 'That charger is no longer at this station.' }
  if (!rules.day) return { ok: false, message: 'The station is closed on that day.' }
  const minutes = lengthOf(booking)
  const from = toMinutes(start)
  const to = from + minutes
  if (!startTimes(rules.day).includes(start) || from < toMinutes(rules.day.openTime)) return { ok: false, message: 'Choose one of the start times shown.' }
  if (to > toMinutes(rules.day.closeTime)) return { ok: false, message: 'That would run past closing. Choose an earlier time.' }

  const buffer = rules.settings.bufferMinutes
  const outcome = await prisma.$transaction(async (tx) => {
    // Lock the day being left and the one being moved to, always in the same
    // order, so two moves crossing each other cannot deadlock.
    const venue = venueOfBooking(booking)!
    const keys = [...new Set([lockKey(venue, booking.chargerId, booking.date), lockKey(venue, chargerId, date)])].sort()
    for (const key of keys) await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`
    const { taken, closed } = await heldExcept(booking, date, rules.ports, tx, chargerId)
    if (peakOverlap(closed, from, to) > 0) return 'closed' as const
    if (peakOverlap(padded(taken, buffer), from, to + buffer) >= rules.ports) return 'full' as const
    // Still the booking that was read: not cancelled or moved by someone else meanwhile.
    const moved = await tx.chargerBooking.updateMany({
      where: { id: booking.id, status: booking.status, date: booking.date, startTime: booking.startTime },
      data: {
        date,
        startTime: start,
        endTime: toClock(to),
        chargerId,
        chargerLabel: chargerId === booking.chargerId ? booking.chargerLabel : rules.label,
        rescheduledFrom: `${booking.date} ${booking.startTime}`,
        ...(note ? { hostNote: note } : {}),
      },
    })
    return moved.count === 1 ? ('moved' as const) : ('changed' as const)
  })
  if (outcome === 'closed') return { ok: false, message: 'The station is closed for part of that time.' }
  if (outcome === 'full') return { ok: false, message: 'That time is taken on this charger. Choose another.' }
  if (outcome === 'changed') return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }
  return { ok: true }
}

function refreshBookings(): void {
  revalidatePath('/business/bookings')
  revalidatePath('/business/dashboard')
  revalidatePath('/business/analytics')
  revalidatePath('/dashboard/bookings')
  revalidatePath('/dashboard/history')
  revalidatePath('/admin/bookings')
}

export async function rescheduleBooking(bookingId: string, date: string, start: string, note?: string): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const reason = typeof note === 'string' ? note.trim().slice(0, 300) : ''
  const result = await moveBooking(found.booking, date, start, reason)
  if (!result.ok) return result
  // Any change the driver asked for is settled by the move.
  await prisma.stationRequest.updateMany({
    where: { bookingId: found.booking.id, status: 'open' },
    data: { status: 'answered', reply: `Moved to ${formatDateLabel(date)}, ${formatClock(start)}.`, answeredByName: found.host.actor.name, answeredAt: new Date() },
  })
  await logBooking(
    found,
    'booking.reschedule',
    `Moved a booking from ${formatDateLabel(found.booking.date)} ${formatClock(found.booking.startTime)} to ${formatDateLabel(date)} ${formatClock(start)} (${found.booking.chargerLabel})`,
  )
  refreshBookings()
  return { ok: true }
}

/** Gives a booking more time, if the charger and the day allow it. */
export async function extendBooking(bookingId: string, extraMinutes: number): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  return extendManaged(found, extraMinutes)
}

async function extendManaged(found: Managed, extraMinutes: number): Promise<HostResult> {
  const { booking } = found
  if (!(EXTEND_OPTIONS as readonly number[]).includes(extraMinutes)) return { ok: false, message: 'Choose how much longer.' }
  if (booking.status !== 'confirmed' && !AT_CHARGER_STATUSES.includes(booking.status as 'charging')) {
    return { ok: false, message: 'Only a confirmed or running booking can be extended.' }
  }
  const rules = await rulesForMove(booking, booking.date)
  if (!rules?.day) return { ok: false, message: 'The station is closed that day.' }

  const from = toMinutes(booking.startTime)
  const oldEnd = toMinutes(booking.endTime)
  const to = oldEnd + extraMinutes
  if (to > toMinutes(rules.day.closeTime)) return { ok: false, message: 'That would run past closing.' }
  if (to - from > Math.max(rules.settings.maxBookingMinutes, oldEnd - from)) {
    return { ok: false, message: `Bookings here can last up to ${formatMinutes(rules.settings.maxBookingMinutes)}.` }
  }

  const buffer = rules.settings.bufferMinutes
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey(venueOfBooking(booking)!, booking.chargerId, booking.date)}))::text`
    const { taken, closed } = await heldExcept(booking, booking.date, rules.ports, tx)
    // Only the added minutes need to be free.
    if (peakOverlap(closed, oldEnd, to) > 0) return 'closed' as const
    if (peakOverlap(padded(taken, buffer), oldEnd, to + buffer) >= rules.ports) return 'full' as const
    const written = await tx.chargerBooking.updateMany({
      where: { id: booking.id, endTime: booking.endTime, status: booking.status },
      data: { endTime: toClock(to), durationMinutes: to - from },
    })
    return written.count === 1 ? ('extended' as const) : ('changed' as const)
  })
  if (outcome === 'closed') return { ok: false, message: 'The station closes during that extra time.' }
  if (outcome === 'full') return { ok: false, message: 'The next booking on this charger starts too soon to extend.' }
  if (outcome === 'changed') return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }

  await logBooking(
    found,
    'booking.extend',
    `Extended the ${formatClock(booking.startTime)} booking on ${formatDateLabel(booking.date)} by ${extraMinutes} min, to ${formatClock(toClock(to))}`,
  )
  refreshBookings()
  return { ok: true }
}

/** The host calls a booking off — with a reason the driver reads. The whole advance is owed back. */
export async function hostCancelBooking(bookingId: string, reason: string): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const { booking } = found
  const note = typeof reason === 'string' ? reason.trim().slice(0, 300) : ''
  if (!note) return { ok: false, message: 'Tell the driver why — they will read it.' }
  if (booking.status !== 'pending' && booking.status !== 'confirmed') return { ok: false, message: 'Only a booking that has not started can be cancelled.' }
  const written = await prisma.chargerBooking.updateMany({
    where: { id: booking.id, status: booking.status },
    data: { status: 'cancelled', cancelledBy: 'host', refundDue: booking.fee, hostNote: note, decidedAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }
  await prisma.stationRequest.updateMany({
    where: { bookingId: booking.id, status: 'open' },
    data: { status: 'declined', reply: 'The booking was cancelled.', answeredByName: found.host.actor.name, answeredAt: new Date() },
  })
  await logBooking(
    found,
    'booking.cancel',
    `Cancelled the ${formatClock(booking.startTime)} booking on ${formatDateLabel(booking.date)}: ${note}`,
  )
  refreshBookings()
  return { ok: true }
}

// ─── The workflow: arrival, charging, completion, no-show, refunds ─

/**
 * The driver has arrived: by the host scanning the driver's QR (method "qr")
 * or tapping "Driver arrived" (method "manual"). Allowed from
 * CHECK_IN_EARLY_MINUTES before the start until the booking's end.
 *
 * A booking already marked a no-show can be checked in too — the host undoing
 * it because the driver did come — but only if nobody has booked the charger
 * for that time since; that is checked under the same lock as a new booking.
 */
async function checkIn(found: Managed, method: 'qr' | 'manual'): Promise<HostResult> {
  const { booking } = found
  if (AT_CHARGER_STATUSES.includes(booking.status as 'charging')) return { ok: false, message: 'This driver is already checked in.' }
  if (booking.status !== 'confirmed' && booking.status !== 'no-show') {
    return { ok: false, message: booking.status === 'pending' ? 'Confirm the booking first.' : 'This booking cannot be checked in.' }
  }
  const now = Date.now()
  if (now < pktInstant(booking.date, booking.startTime) - CHECK_IN_EARLY_MINUTES * 60_000) {
    return {
      ok: false,
      message: `Check-in opens ${CHECK_IN_EARLY_MINUTES} minutes before the start, at ${formatClock(toClock(Math.max(0, toMinutes(booking.startTime) - CHECK_IN_EARLY_MINUTES)))}.`,
    }
  }
  if (now > pktInstant(booking.date, booking.endTime)) return { ok: false, message: 'This booking has already ended.' }

  const venue = venueOfBooking(booking)
  if (!venue) return { ok: false, message: 'This booking has no listing.' }
  const from = toMinutes(booking.startTime)
  const to = toMinutes(booking.endTime)
  const rules = booking.status === 'no-show' ? await rulesForMove(booking, booking.date) : null
  const outcome = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey(venue, booking.chargerId, booking.date)}))::text`
    if (booking.status === 'no-show') {
      // The slot was released; take it back only if it is still free.
      const { taken } = await heldExcept(booking, booking.date, rules?.ports ?? 1, tx)
      if (peakOverlap(taken, from, to) >= (rules?.ports ?? 1)) return 'taken' as const
    }
    const written = await tx.chargerBooking.updateMany({
      where: { id: booking.id, status: booking.status },
      data: { status: 'checked-in', arrivedAt: new Date(), checkInMethod: method, refundDue: null },
    })
    return written.count === 1 ? ('done' as const) : ('changed' as const)
  })
  if (outcome === 'taken') return { ok: false, message: 'Another driver has booked this charger for that time since it was released.' }
  if (outcome === 'changed') return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }
  await logBooking(
    found,
    'booking.arrived',
    `Checked in the ${formatClock(booking.startTime)} booking on ${formatDateLabel(booking.date)} (${method === 'qr' ? 'QR scanned' : 'by hand'})`,
  )
  refreshBookings()
  refreshVenue(venue)
  return { ok: true }
}

function refreshVenue(venue: Venue): void {
  revalidatePath('/map')
  if (venue.kind === 'business') revalidatePath(`/station/${venue.id}`)
}

/** "Driver arrived": the host checks the driver in by hand. */
export async function checkInBooking(bookingId: string): Promise<HostResult> {
  await sweepBookings()
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  return checkIn(found, 'manual')
}

/** The host scanned the driver's QR code, which opened /check-in/<token>. */
export async function checkInByToken(token: string): Promise<HostResult> {
  if (typeof token !== 'string' || token.length < 16 || token.length > 64) return { ok: false, message: 'That code is not valid.' }
  await sweepBookings()
  const row = await prisma.chargerBooking.findUnique({ where: { checkInToken: token }, select: { id: true } })
  if (!row) return { ok: false, message: 'That code is not valid.' }
  const found = await loadManagedBooking(row.id)
  if (!found) return { ok: false, message: 'Only the host of this charger can check this booking in.' }
  return checkIn(found, 'qr')
}

/** The car is plugged in and charging: records the real start time. An older "active" booking can start too. */
export async function startCharging(bookingId: string): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const { booking } = found
  if (booking.status !== 'checked-in' && booking.status !== 'active') {
    return { ok: false, message: booking.status === 'charging' ? 'Charging has already started.' : 'Check the driver in first.' }
  }
  const written = await prisma.chargerBooking.updateMany({
    where: { id: booking.id, status: booking.status },
    data: { status: 'charging', chargingStartedAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }
  await logBooking(found, 'booking.charging', `Started charging on the ${formatClock(booking.startTime)} booking (${booking.chargerLabel})`)
  refreshBookings()
  const venue = venueOfBooking(booking)
  if (venue) refreshVenue(venue)
  return { ok: true }
}

export interface SessionInput {
  sessionStart: string
  sessionEnd: string
  deliveredKwh: number
  /** Only when the booking has no price per unit: the energy charge in rupees. */
  amountCharged?: number | null
  balancePaidVia?: BalanceMethod | null
}

/**
 * The host records the session once the car has left: when charging started
 * and ended, the energy the charger delivered, and how any balance was paid.
 *
 * The bill is worked out here, from what the booking was made at: the energy
 * at its price per kWh, never under the listing's minimum charge, plus the
 * overstay fee for every minute the session ran past the booking's end and its
 * grace. When the booking had no price, the host enters the energy charge.
 * Recording again corrects it; the invoice number stays the same.
 */
export async function completeBookingSession(bookingId: string, input: SessionInput): Promise<HostResult & { invoiceNo?: string }> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const { booking } = found
  // The workflow ends here from Charging (or Checked in, if the host skipped
  // the tap); Completed can be corrected. A booking made before the workflow
  // existed can still be closed from Confirmed, as it always could.
  const legacy = !booking.policy
  const recordable = ['charging', 'checked-in', 'active', 'completed'].includes(booking.status) || (legacy && booking.status === 'confirmed')
  if (!recordable) {
    return { ok: false, message: booking.status === 'confirmed' ? 'Check the driver in and start charging first.' : 'This booking cannot be recorded as charged.' }
  }
  if (booking.status === 'confirmed' && !slotHasStarted(booking.date, booking.startTime)) return { ok: false, message: 'This booking has not started yet.' }

  if (!isClockTime(input?.sessionStart) || !isClockTime(input?.sessionEnd)) return { ok: false, message: 'Enter when charging started and ended.' }
  const length = minutesBetween(input.sessionStart, input.sessionEnd)
  if (length <= 0) return { ok: false, message: 'The end time must be after the start time.' }
  if (length > 12 * 60) return { ok: false, message: 'A session cannot be longer than 12 hours.' }
  const now = karachiNow()
  if (booking.date === now.date && toMinutes(input.sessionEnd) > now.minutes + 1) return { ok: false, message: 'The end time is still in the future.' }

  const kwh = Math.round(Number(input?.deliveredKwh) * 100) / 100
  if (!Number.isFinite(kwh) || kwh <= 0 || kwh > MAX_SESSION_KWH) {
    return { ok: false, message: `Enter the energy delivered in kWh, as the charger shows it (up to ${MAX_SESSION_KWH}).` }
  }

  let energy: number
  if (booking.pricePerKwh) {
    energy = billFor(kwh, booking.pricePerKwh, { minimumCharge: booking.minimumCharge ?? 0 }) ?? 0
  } else {
    energy = Number(input?.amountCharged)
    if (!Number.isInteger(energy) || energy < 0 || energy > 1_000_000) {
      return { ok: false, message: 'This booking had no price per unit. Enter the amount charged in whole rupees.' }
    }
  }
  // Overstay: minutes past the booking's end, after the listing's grace.
  let overstay = 0
  if (booking.idleFeePerMinute && booking.businessId) {
    const pricing = await getPricing(booking.businessId)
    const over = toMinutes(input.sessionEnd) - toMinutes(booking.endTime) - pricing.idleGraceMinutes
    if (over > 0) overstay = over * booking.idleFeePerMinute
  }
  const amount = energy + overstay

  let paidVia: BalanceMethod
  if (amount <= booking.fee) paidVia = 'advance'
  else if (input?.balancePaidVia && BALANCE_METHODS.includes(input.balancePaidVia)) paidVia = input.balancePaidVia
  else return { ok: false, message: 'Choose how the driver paid the rest of the bill.' }

  const invoiceNo = booking.invoiceNo ?? `PP-${booking.date.replace(/-/g, '')}-${booking.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`
  try {
    await prisma.chargerBooking.update({
      where: { id: booking.id },
      data: {
        status: 'completed',
        sessionStart: input.sessionStart,
        sessionEnd: input.sessionEnd,
        deliveredKwh: kwh,
        amountCharged: amount,
        balancePaidVia: paidVia,
        completedAt: new Date(),
        invoiceNo,
        // An advance bigger than the bill is owed back, and tracked like any refund.
        refundDue: amount < booking.fee ? booking.fee - amount : null,
      },
    })
  } catch (error) {
    console.error('[booking] could not record the session', booking.id, error)
    return { ok: false, message: 'Could not save the session. Try again.' }
  }
  await logBooking(found, 'booking.completed', `Recorded the ${formatClock(booking.startTime)} session: ${kwh} kWh, PKR ${amount}`)
  refreshBookings()
  const venue = venueOfBooking(booking)
  if (venue) refreshVenue(venue)
  return { ok: true, invoiceNo }
}

/**
 * The driver never came. A booking made under a policy becomes a no-show by
 * itself once the grace period ends; the host can also mark it from then on.
 * One made before policies existed is marked by hand, as before.
 */
export async function markBookingNoShow(bookingId: string): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const { booking } = found
  if (booking.status !== 'confirmed') return { ok: false, message: 'Only a confirmed booking can be marked as a no-show.' }
  const policy = parsePolicy(booking.policy)
  if (policy ? noShowAt(policy, booking.date, booking.startTime) > Date.now() : !slotHasStarted(booking.date, booking.startTime)) {
    return { ok: false, message: policy ? `The driver still has the ${policy.graceMinutes}-minute grace period.` : 'This booking has not started yet.' }
  }
  const written = await prisma.chargerBooking.updateMany({
    where: { id: booking.id, status: 'confirmed' },
    data: { status: 'no-show', decidedAt: new Date(), refundDue: policy ? noShowRefund(booking.fee, policy) : null },
  })
  if (written.count !== 1) return { ok: false, message: 'This booking changed a moment ago. Reload and try again.' }
  await logBooking(found, 'booking.no-show', `Marked the driver as a no-show for the ${formatClock(booking.startTime)} booking on ${formatDateLabel(booking.date)}`)
  refreshBookings()
  return { ok: true }
}

/** The host has sent the driver the refund they were owed, with its transaction reference. */
export async function markRefundSent(bookingId: string, reference: string): Promise<HostResult> {
  const found = await loadManagedBooking(bookingId)
  if (!found) return NOT_MANAGED
  const { booking } = found
  if (!booking.refundDue || booking.refundDue <= 0) return { ok: false, message: 'Nothing is owed back on this booking.' }
  if (booking.refundSentAt) return { ok: false, message: 'This refund is already marked as sent.' }
  const ref = typeof reference === 'string' ? reference.trim().slice(0, 60) : ''
  if (ref.length < 4) return { ok: false, message: 'Enter the transaction ID of the refund, so the driver can match it.' }
  await prisma.chargerBooking.update({ where: { id: booking.id }, data: { refundSentAt: new Date(), refundReference: ref } })
  await logBooking(found, 'booking.refund-sent', `Sent a refund of PKR ${booking.refundDue} (ref ${ref})`)
  refreshBookings()
  return { ok: true }
}

// ─── Driver requests ────────────────────────────────────

const REQUEST_NOTE_MAX = 300

/**
 * A driver asks to move their booking — another day or time, or another
 * charger at the same listing — keeping its length. The time asked for is
 * checked against the calendar now, so a driver is never left waiting on one
 * that was never free; accepting checks again under the booking lock.
 */
export async function requestSlotChange(bookingId: string, date: string, start: string, note?: string, chargerId?: string): Promise<HostResult> {
  if (!BOOKINGS_LIVE) return { ok: false, message: BOOKINGS_OFF_MESSAGE }
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage your bookings.' }
  await sweepBookings()
  const booking = await prisma.chargerBooking.findUnique({ where: { id: String(bookingId ?? '') }, select: { ...MANAGED_SELECT } })
  if (!booking || booking.userId !== userId) return { ok: false, message: 'That booking is not yours.' }
  if (booking.status !== 'pending' && booking.status !== 'confirmed') return { ok: false, message: 'This booking can no longer be changed.' }
  if (slotHasStarted(booking.date, booking.startTime)) return { ok: false, message: 'This booking has already started. You can ask for more time instead.' }
  if (!isDateKey(date) || !isClockTime(start) || slotHasStarted(date, start)) return { ok: false, message: 'Choose a day and time in the future.' }
  const target = chargerId || booking.chargerId
  if (date === booking.date && start === booking.startTime && target === booking.chargerId) return { ok: false, message: 'That is the time you already have.' }

  const rules = await rulesForMove(booking, date, target)
  if (!rules) return { ok: false, message: 'That charger is not at this station.' }
  if (!rules.day) return { ok: false, message: 'The station is closed on that day.' }
  const { taken, closed } = await heldExcept(booking, date, rules.ports, prisma, target)
  const fits = fittingStarts({ ...rules.day, minNoticeMinutes: 0 }, date, lengthOf(booking), rules.ports, [...taken, ...closed], [])
  if (!fits.some((option) => option.start === start)) return { ok: false, message: 'That time is no longer free. Choose another.' }

  return createDriverRequest(booking, userId, { kind: 'slot-change', date, startTime: start, chargerId: target === booking.chargerId ? null : target, extraMinutes: null }, note)
}

/** A driver asks for more time at the end of their booking. */
export async function requestExtension(bookingId: string, extraMinutes: number, note?: string): Promise<HostResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage your bookings.' }
  await sweepBookings()
  const booking = await prisma.chargerBooking.findUnique({ where: { id: String(bookingId ?? '') }, select: { ...MANAGED_SELECT } })
  if (!booking || booking.userId !== userId) return { ok: false, message: 'That booking is not yours.' }
  if (!(EXTEND_OPTIONS as readonly number[]).includes(extraMinutes)) return { ok: false, message: 'Choose how much more time you need.' }
  if (booking.status !== 'pending' && booking.status !== 'confirmed' && !AT_CHARGER_STATUSES.includes(booking.status as 'charging')) {
    return { ok: false, message: 'This booking can no longer be changed.' }
  }
  if (slotHasStarted(booking.date, booking.endTime)) return { ok: false, message: 'This booking has already ended.' }

  const rules = await rulesForMove(booking, booking.date)
  if (!rules?.day) return { ok: false, message: 'The station is closed that day.' }
  const oldEnd = toMinutes(booking.endTime)
  const to = oldEnd + extraMinutes
  if (to > toMinutes(rules.day.closeTime)) return { ok: false, message: 'That would run past closing time. Choose less time.' }
  const { taken, closed } = await heldExcept(booking, booking.date, rules.ports)
  if (peakOverlap(closed, oldEnd, to) > 0) return { ok: false, message: 'The station closes during that extra time.' }
  if (peakOverlap(padded(taken, rules.settings.bufferMinutes), oldEnd, to + rules.settings.bufferMinutes) >= rules.ports) {
    return { ok: false, message: 'Another driver has this charger booked straight after. Choose less time.' }
  }

  return createDriverRequest(booking, userId, { kind: 'extend', date: booking.date, startTime: booking.startTime, chargerId: null, extraMinutes }, note)
}

async function createDriverRequest(
  booking: ManagedBooking,
  userId: string,
  ask: { kind: 'slot-change' | 'extend'; date: string; startTime: string; chargerId: string | null; extraMinutes: number | null },
  note?: string,
): Promise<HostResult> {
  const open = await prisma.stationRequest.count({ where: { bookingId: booking.id, status: 'open' } })
  if (open > 0) return { ok: false, message: 'You already asked to change this booking. Wait for the station to answer, or withdraw it.' }
  const limit = await checkLimits([{ key: `station-request:user:${userId}`, limit: 10, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many requests') }
  const text = checkText(note ?? '', 'your note', { max: REQUEST_NOTE_MAX })
  if (!text.ok) return text
  await prisma.stationRequest.create({
    data: {
      id: randomUUID(),
      businessId: booking.businessId,
      stationId: booking.businessId ? null : booking.stationId,
      userId,
      bookingId: booking.id,
      ...ask,
      note: text.value || null,
    },
  })
  revalidatePath('/business/bookings')
  revalidatePath('/admin/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true }
}

/** A driver takes back a request the station has not answered yet. */
export async function withdrawRequest(requestId: string): Promise<HostResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage your bookings.' }
  const written = await prisma.stationRequest.updateMany({
    where: { id: String(requestId ?? ''), userId, status: 'open' },
    data: { status: 'withdrawn', answeredAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'That request has already been answered.' }
  revalidatePath('/business/bookings')
  revalidatePath('/admin/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true }
}

/** A driver asks a station whether a charger is free at a time they have in mind. */
export async function askAvailability(businessId: string, date: string, start: string, note?: string): Promise<HostResult> {
  if (!BOOKINGS_LIVE) return { ok: false, message: BOOKINGS_OFF_MESSAGE }
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to ask the station.' }
  const business = await prisma.business.findUnique({ where: { id: String(businessId ?? '') }, select: { id: true, status: true, userId: true } })
  if (!business || business.status !== 'approved') return { ok: false, message: 'This station is not taking questions.' }
  if (business.userId === userId) return { ok: false, message: 'This is your own station.' }
  if (!isDateKey(date) || !isClockTime(start) || slotHasStarted(date, start)) return { ok: false, message: 'Choose a day and time in the future.' }
  if (!bookableDates().includes(date)) return { ok: false, message: 'You can ask about a time later today.' }

  const limit = await checkLimits([{ key: `station-request:user:${userId}`, limit: 10, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many requests') }
  const text = checkText(note ?? '', 'your question', { max: REQUEST_NOTE_MAX })
  if (!text.ok) return text

  await prisma.stationRequest.create({
    data: { id: randomUUID(), businessId: business.id, userId, kind: 'availability', date, startTime: start, note: text.value || null },
  })
  revalidatePath('/business/bookings')
  revalidatePath('/dashboard/bookings')
  return { ok: true }
}

/**
 * The host answers a request. A slot change is accepted by moving the booking
 * (held to every rule a new booking is), or declined with a word of why; an
 * availability question gets a written answer.
 */
export async function answerRequest(requestId: string, action: 'accept' | 'decline' | 'answer', reply?: string): Promise<HostResult> {
  const request = await prisma.stationRequest.findUnique({
    where: { id: String(requestId ?? '') },
    select: { id: true, businessId: true, stationId: true, bookingId: true, kind: true, date: true, startTime: true, chargerId: true, extraMinutes: true, status: true },
  })
  if (!request) return { ok: false, message: 'That request no longer exists.' }
  // A partner's requests are answered by its owner or an operator given
  // Bookings; a station's by the Super Admin.
  const partner = request.businessId ? await loadListingFor(request.businessId, 'bookings') : null
  const admin = !request.businessId && request.stationId ? await getAdminActor() : null
  const actorName = partner?.actor.name ?? admin?.name ?? null
  if (!actorName) return { ok: false, message: 'You do not have access to bookings on this station.' }
  if (request.status !== 'open') return { ok: false, message: 'This request has already been answered.' }
  const text = typeof reply === 'string' ? reply.trim().slice(0, REQUEST_NOTE_MAX) : ''

  let status: 'accepted' | 'declined' | 'answered'
  let summary: string
  if (request.kind === 'slot-change' && action === 'accept') {
    if (!request.bookingId) return { ok: false, message: 'The booking is gone.' }
    const found = await loadManagedBooking(request.bookingId)
    if (!found) return NOT_MANAGED
    const moved = await moveBooking(found.booking, request.date, request.startTime, text, request.chargerId ?? found.booking.chargerId)
    if (!moved.ok) return { ok: false, message: `${moved.message} Decline the request instead, or move the booking to a free time.` }
    status = 'accepted'
    summary = `Accepted a change to ${formatDateLabel(request.date)} ${formatClock(request.startTime)}`
  } else if (request.kind === 'extend' && action === 'accept') {
    if (!request.bookingId || !request.extraMinutes) return { ok: false, message: 'The booking is gone.' }
    const found = await loadManagedBooking(request.bookingId)
    if (!found) return NOT_MANAGED
    const extended = await extendManaged(found, request.extraMinutes)
    if (!extended.ok) return { ok: false, message: `${extended.message} Decline the request instead.` }
    status = 'accepted'
    summary = `Accepted ${request.extraMinutes} more minutes on the ${formatClock(request.startTime)} booking`
  } else if (action === 'decline') {
    status = 'declined'
    summary = `Declined a ${request.kind === 'availability' ? 'question' : 'change request'} for ${formatDateLabel(request.date)} ${formatClock(request.startTime)}`
  } else if (action === 'answer' && request.kind === 'availability') {
    if (!text) return { ok: false, message: 'Write your answer.' }
    status = 'answered'
    summary = `Answered a question about ${formatDateLabel(request.date)} ${formatClock(request.startTime)}`
  } else {
    return { ok: false, message: 'Choose how to answer.' }
  }

  const written = await prisma.stationRequest.updateMany({
    where: { id: request.id, status: 'open' },
    data: { status, reply: text || null, answeredByName: actorName, answeredAt: new Date() },
  })
  if (written.count !== 1) return { ok: false, message: 'Someone answered this a moment ago.' }
  if (partner) await logActivity(partner.business.id, partner.actor, `request.${status}`, summary)
  else if (admin) await logAdminAction(admin, `request.${status}`, 'station', request.stationId, summary)
  refreshBookings()
  return { ok: true }
}
