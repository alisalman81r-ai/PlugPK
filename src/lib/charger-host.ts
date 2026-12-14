// src/lib/charger-host.ts

/**
 * The rules of running a listing as a host: what state a charger is in, what
 * a payout account needs, and which booking slots exist on a given day.
 *
 * Plain synchronous code, shared by the portal, the station page, the server
 * actions and the booking panel, so the slot a driver is offered is the slot
 * the server will accept.
 *
 * Times are Pakistan time throughout. A booking is a calendar date and a
 * wall-clock start (YYYY-MM-DD, HH:MM) because that is what a host and a
 * driver both mean by "Tuesday at 6"; Pakistan has no daylight saving, so the
 * pair is unambiguous.
 */

import type { PolicyKey } from './booking-policy'
import { estimateCharge } from './charging-time'

// ─── Charger condition ──────────────────────────────────

export type ChargerCondition = 'working' | 'maintenance' | 'not-working'

export const CHARGER_CONDITIONS: ChargerCondition[] = ['working', 'maintenance', 'not-working']

export const CONDITION_LABEL: Record<ChargerCondition, string> = {
  working: 'Working',
  maintenance: 'Under maintenance',
  'not-working': 'Not working',
}

/** Short form for buttons. */
export const CONDITION_SHORT: Record<ChargerCondition, string> = {
  working: 'Working',
  maintenance: 'Maintenance',
  'not-working': 'Not working',
}

// ─── Payout accounts ────────────────────────────────────

export type PayoutMethod = 'bank' | 'jazzcash' | 'easypaisa'
export const PAYOUT_METHODS: PayoutMethod[] = ['bank', 'jazzcash', 'easypaisa']
export const PAYOUT_METHOD_LABEL: Record<PayoutMethod, string> = {
  bank: 'Bank account',
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
}
export const MAX_PAYOUT_ACCOUNTS = 3

/** What a driver sees of a payout account. No bytes; the QR has its own URL. */
export interface PayoutAccountView {
  id: string
  method: PayoutMethod
  provider: string | null
  accountTitle: string
  accountNumber: string
  iban: string | null
  hasQr: boolean
}

// ─── Pricing and slots ──────────────────────────────────

/**
 * How often a booking may start. A booking's length is not chosen by the host
 * any more — it is however long the driver's car needs on that charger — so
 * the host only sets how finely start times are offered.
 * (`HostSettings.slotMinutes` holds this; the column kept its name.)
 */
export const START_STEPS = [15, 30, 60] as const
export const MAX_PRICE_PER_KWH = 500
export const MAX_BOOKING_FEE = 20000
/**
 * Bookings are for the same day only: a driver books the charger for the day
 * they are travelling, never days in advance. Every listing follows this,
 * whatever an older HostSettings.daysAhead row still holds.
 */
export const BOOKING_DAYS_AHEAD = 1

/** The choices a host has for each slot rule (HostSettingsView). */
export const BUFFER_OPTIONS = [0, 5, 10, 15, 30, 60] as const
export const DAYS_AHEAD_OPTIONS = [BOOKING_DAYS_AHEAD] as const
export const NOTICE_OPTIONS = [0, 30, 60, 120, 240] as const
export const MAX_LENGTH_OPTIONS = [60, 120, 180, 240, 360, 480] as const

export interface HostSettingsView {
  pricePerKwh: number | null
  bookingEnabled: boolean
  bookingFee: number
  slotMinutes: number
  openTime: string
  closeTime: string
  /** Minutes kept free after each booking on the same port. */
  bufferMinutes: number
  /** How many days ahead, today included, a driver can book. */
  daysAhead: number
  /** How soon before its start a slot can still be booked. */
  minNoticeMinutes: number
  /** The longest booking this listing takes. */
  maxBookingMinutes: number
  /** This listing's changes to the platform booking policy; null keeps the default. */
  overrides?: Partial<Record<PolicyKey, number | null>>
}

export const DEFAULT_SLOT_RULES = { bufferMinutes: 0, daysAhead: BOOKING_DAYS_AHEAD, minNoticeMinutes: 0, maxBookingMinutes: 8 * 60 }

export const DEFAULT_HOST_SETTINGS: HostSettingsView = {
  pricePerKwh: null,
  bookingEnabled: false,
  bookingFee: 0,
  slotMinutes: 60,
  openTime: '09:00',
  closeTime: '21:00',
  ...DEFAULT_SLOT_RULES,
}

/** 'None', '30 min', '2 hours', '1 day' — for the slot rule choices. */
export function formatMinutes(minutes: number): string {
  if (minutes === 0) return 'None'
  if (minutes % 1440 === 0) return `${minutes / 1440} day${minutes === 1440 ? '' : 's'}`
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? '' : 's'}`
  return `${minutes} min`
}

export function isClockTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
}

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const toClock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** The start step in force, falling back for rows saved under the old slot lengths. */
export function startStep(settings: Pick<HostSettingsView, 'slotMinutes'>): number {
  return (START_STEPS as readonly number[]).includes(settings.slotMinutes) ? settings.slotMinutes : 30
}

/** Every time a booking may start, opening onwards. */
export function startTimes(settings: Pick<HostSettingsView, 'openTime' | 'closeTime' | 'slotMinutes'>): string[] {
  const open = toMinutes(settings.openTime)
  const close = toMinutes(settings.closeTime)
  const step = startStep(settings)
  const times: string[] = []
  for (let start = open; start < close; start += step) times.push(toClock(start))
  return times
}

// ─── How long a booking holds a charger ─────────────────

/** Plugging in, paying and moving the car off, on top of the charge itself. */
export const HANDOVER_MINUTES = 10
/** Bookings are held in whole quarter hours, so a timetable stays readable. */
export const BOOKING_GRANULARITY = 15
export const MIN_BOOKING_MINUTES = 15
/** Longer than any one sitting a host should be asked to hold a charger for. */
export const MAX_BOOKING_MINUTES = 8 * 60

/** The time a charge reserves: the charge, the handover, rounded up to 15 minutes. */
export function bookingMinutes(chargeMinutes: number): number {
  const raw = Math.ceil((chargeMinutes + HANDOVER_MINUTES) / BOOKING_GRANULARITY) * BOOKING_GRANULARITY
  return Math.max(MIN_BOOKING_MINUTES, raw)
}

/** AC or DC, from the plug: these three are DC fast-charging standards. */
export function chargeModeFor(connectorType: string): 'ac' | 'dc' {
  return ['CCS2', 'CHAdeMO', 'GBT'].includes(connectorType) ? 'dc' : 'ac'
}

/**
 * The most cars charging at once anywhere inside [start, end), given the
 * bookings already holding this charger. Intervals are minutes past
 * midnight, end-exclusive: a booking ending at 6:00 and one starting at 6:00
 * do not overlap.
 */
export function peakOverlap(held: { start: number; end: number }[], start: number, end: number): number {
  const events: [number, number][] = []
  for (const booking of held) {
    if (booking.end <= start || booking.start >= end) continue
    events.push([Math.max(booking.start, start), 1], [Math.min(booking.end, end), -1])
  }
  // Ends before starts at the same minute, so back-to-back is never a clash.
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let current = 0
  let peak = 0
  for (const [, change] of events) {
    current += change
    peak = Math.max(peak, current)
  }
  return peak
}

/** Now in Pakistan, as a date key and minutes past midnight. */
export function karachiNow(now = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Karachi',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '00'
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  }
}

/** The dates a driver can book, today first: `days` of them (today only by default). */
export function bookableDates(now = new Date(), days: number = BOOKING_DAYS_AHEAD): string[] {
  const today = karachiNow(now).date
  const base = Date.parse(`${today}T00:00:00Z`)
  return Array.from({ length: Math.max(1, days) }, (_, day) =>
    new Date(base + day * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  )
}

/**
 * A slot that has already started can no longer be booked — nor one starting
 * sooner than the host's minimum notice. Compared in real time, so a notice
 * that crosses midnight still counts.
 */
export function slotHasStarted(date: string, start: string, now = new Date(), noticeMinutes = 0): boolean {
  // Pakistan is UTC+5 all year.
  const startsAt = Date.parse(`${date}T${start}:00Z`) - 5 * 60 * 60 * 1000
  // Started at or before now; or less than the notice away (exactly the notice is fine).
  return startsAt <= now.getTime() || startsAt < now.getTime() + noticeMinutes * 60 * 1000
}

export function formatDateLabel(date: string): string {
  return new Intl.DateTimeFormat('en-PK', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  )
}

/** "6:00 pm" from "18:00". */
export function formatClock(time: string): string {
  const minutes = toMinutes(time)
  // A 24-hour day closes at 24:00.
  if (minutes >= 24 * 60) return 'midnight'
  const hour = Math.floor(minutes / 60)
  const suffix = hour >= 12 ? 'pm' : 'am'
  return `${((hour + 11) % 12) + 1}:${String(minutes % 60).padStart(2, '0')} ${suffix}`
}

// ─── Bookings ───────────────────────────────────────────

/**
 * The workflow:
 *
 *   pending ──host confirms──▶ confirmed ──arrival (QR / host)──▶ checked-in
 *      │                          │                                  │
 *      │                          │                         host: Start charging
 *      │                          │                                  ▼
 *      │                          │                              charging ──host records──▶ completed
 *      │                          └─ no check-in by start + grace ─▶ no-show (automatic; host can undo)
 *      └─ not confirmed in time ─▶ cancelled (automatic)
 *
 *   pending / confirmed ──▶ cancelled, by the driver or the host.
 *
 * Two stored values are older names, read but never written: 'declined' (a
 * host's refusal, shown as "Cancelled by host") and 'active' (a car that had
 * arrived, shown as "Checked in").
 */
export type BookingStatus = 'pending' | 'confirmed' | 'checked-in' | 'charging' | 'completed' | 'cancelled' | 'no-show' | 'declined' | 'active'

/** The seven states drivers and hosts see, in order. */
export const BOOKING_STATES: BookingStatus[] = ['pending', 'confirmed', 'checked-in', 'charging', 'completed', 'cancelled', 'no-show']

/** Statuses that hold a slot: nobody else can book that charger for that time. */
export const HOLDING_STATUSES: BookingStatus[] = ['pending', 'confirmed', 'checked-in', 'charging', 'active']

/** A driver at the charger now: checked in or charging. */
export const AT_CHARGER_STATUSES: BookingStatus[] = ['checked-in', 'charging', 'active']

/** Statuses that are over: shown under Past. */
export const FINISHED_STATUSES: BookingStatus[] = ['declined', 'cancelled', 'completed', 'no-show']

export const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  'checked-in': 'Checked in',
  charging: 'Charging',
  completed: 'Completed',
  cancelled: 'Cancelled',
  'no-show': 'No-show',
  declined: 'Cancelled by host',
  active: 'Checked in',
}

/** "Cancelled by you / by the host / automatically", from who cancelled it. */
export function cancelledLabel(status: string, cancelledBy: string | null, viewer: 'driver' | 'host'): string {
  if (status === 'declined' || cancelledBy === 'host') return viewer === 'host' ? 'Cancelled by you' : 'Cancelled by host'
  if (cancelledBy === 'driver') return viewer === 'driver' ? 'Cancelled by you' : 'Cancelled by driver'
  if (cancelledBy === 'system') return 'Cancelled automatically'
  return 'Cancelled'
}

// ─── Recorded sessions and invoices ─────────────────────

/** How the part of the bill above the advance was settled. */
export type BalanceMethod = 'advance' | 'cash' | 'bank' | 'jazzcash' | 'easypaisa' | 'card'

export const BALANCE_METHODS: BalanceMethod[] = ['cash', 'bank', 'jazzcash', 'easypaisa', 'card']

export const BALANCE_METHOD_LABEL: Record<BalanceMethod, string> = {
  advance: 'Covered by the advance',
  cash: 'Cash',
  bank: 'Bank transfer',
  jazzcash: 'JazzCash',
  easypaisa: 'Easypaisa',
  card: 'Card',
}

/** The most energy one session can record: well above any car battery sold in Pakistan. */
export const MAX_SESSION_KWH = 250

/** Minutes between two clock times on the same day. */
export function minutesBetween(start: string, end: string): number {
  return toMinutes(end) - toMinutes(start)
}

/**
 * The bill for a recorded session, as an invoice lists it: the energy at the
 * booking's price (or the amount the host entered when no price was set), the
 * listing's minimum charge if the energy came to less, any overstay fee, the
 * advance already paid, and what was left to pay — or to refund.
 */
export function sessionBill(input: { amountCharged: number; fee: number; energyCharge?: number; overstayFee?: number }): {
  total: number
  energy: number
  minimumTopUp: number
  overstay: number
  advance: number
  balance: number
  refund: number
} {
  const total = Math.max(0, Math.round(input.amountCharged))
  const overstay = Math.max(0, Math.round(input.overstayFee ?? 0))
  const energy = Math.max(0, Math.round(input.energyCharge ?? total - overstay))
  const minimumTopUp = Math.max(0, total - overstay - energy)
  const advance = Math.max(0, input.fee)
  return { total, energy, minimumTopUp, overstay, advance, balance: Math.max(0, total - advance), refund: Math.max(0, advance - total) }
}

/** How much a booking can be extended by, at a time. */
export const EXTEND_OPTIONS = [15, 30, 60] as const
/** A car can be marked arrived this early, and a no-show this long after its start. */
export const ARRIVE_EARLY_MINUTES = 30
export const NO_SHOW_AFTER_MINUTES = 15

export type RequestKind = 'slot-change' | 'availability'
export type RequestStatus = 'open' | 'accepted' | 'declined' | 'answered'

/** "45 min", "1 h 30 min". */
export function formatSpan(minutes: number): string {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${rest} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

/** What the booking panel needs to know about a car to time a charge. */
export interface BookingCar {
  slug: string
  name: string
  batteryKwh: number
  acKw: number | null
  dcKw: number | null
}

export type ChargePlan =
  | { ok: true; chargeMinutes: number; minutes: number; energyKwh: number; gridKwh: number; powerKw: number; mode: 'ac' | 'dc' }
  | { ok: false; message: string }

/**
 * How long this car needs on this charger to go from one level to another,
 * and therefore how long the booking holds it. The booking panel shows this
 * and the server recomputes it from the same inputs — the duration a driver
 * books is never a number the browser chose.
 */
export function planCharge(input: {
  batteryKwh: number | null
  acKw: number | null
  dcKw: number | null
  connectorType: string
  chargerKw: number
  fromPct: number
  toPct: number
}): ChargePlan {
  if (!Number.isInteger(input.fromPct) || !Number.isInteger(input.toPct)) {
    return { ok: false, message: 'Choose your current and target charge.' }
  }
  if (input.fromPct < 0 || input.toPct > 100 || input.toPct <= input.fromPct) {
    return { ok: false, message: 'Your target charge must be above your current charge.' }
  }
  const mode = chargeModeFor(input.connectorType)
  const estimate = estimateCharge({
    batteryKwh: input.batteryKwh,
    fromPct: input.fromPct,
    toPct: input.toPct,
    mode,
    chargerKw: input.chargerKw,
    carLimitKw: mode === 'ac' ? input.acKw : input.dcKw,
    ratePerKwh: null,
  })
  if (!estimate.ok) return { ok: false, message: estimate.message }
  const minutes = bookingMinutes(estimate.minutes)
  if (minutes > MAX_BOOKING_MINUTES) {
    return {
      ok: false,
      message: `That charge would take over ${MAX_BOOKING_MINUTES / 60} hours on this charger. Choose a lower target or a faster charger.`,
    }
  }
  return {
    ok: true,
    chargeMinutes: Math.round(estimate.minutes),
    minutes,
    energyKwh: Math.round(estimate.energyKwh * 10) / 10,
    gridKwh: Math.round(estimate.gridKwh * 10) / 10,
    powerKw: estimate.powerKw,
    mode,
  }
}

/** The durations a driver can book directly, when they would rather choose a time than a charge level. */
export const TIMED_OPTIONS = [30, 45, 60, 90, 120, 180, 240] as const

/**
 * A booking by time: the driver says how long they want the charger, and the
 * panel shows roughly how much energy that is. The booking holds exactly the
 * chosen time (handover included — it is the driver's time to use); the
 * energy is an upper bound at the charger's and car's rated power, capped at
 * the car's battery, and is never stored as if it were the plan.
 */
export function planTimedCharge(input: {
  minutes: number
  batteryKwh: number | null
  acKw: number | null
  dcKw: number | null
  connectorType: string
  chargerKw: number
}): ChargePlan {
  const minutes = Number(input.minutes)
  if (!(TIMED_OPTIONS as readonly number[]).includes(minutes)) return { ok: false, message: 'Choose how long you need the charger.' }
  if (!(input.chargerKw > 0)) return { ok: false, message: 'This charger has no power rating on record.' }
  const mode = chargeModeFor(input.connectorType)
  const carLimit = mode === 'ac' ? input.acKw : input.dcKw
  const powerKw = carLimit && carLimit > 0 ? Math.min(input.chargerKw, carLimit) : input.chargerKw
  const chargeMinutes = Math.max(0, minutes - HANDOVER_MINUTES)
  const rated = (powerKw * chargeMinutes) / 60
  const energy = input.batteryKwh && input.batteryKwh > 0 ? Math.min(rated, input.batteryKwh) : rated
  return {
    ok: true,
    chargeMinutes,
    minutes,
    energyKwh: Math.round(energy * 10) / 10,
    gridKwh: Math.round(energy * 10) / 10,
    powerKw,
    mode,
  }
}

export function chargerLabel(charger: { connectorType: string; maxPowerKw: number }, index: number): string {
  return `Charger ${index + 1} · ${charger.connectorType} · ${charger.maxPowerKw} kW`
}
