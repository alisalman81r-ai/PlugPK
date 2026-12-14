// src/lib/booking-policy.ts

/**
 * The booking policy: when a driver can cancel for free, what a late
 * cancellation or a no-show costs, how long the grace period is, and how long
 * a host has to confirm a request before it lapses.
 *
 * The Super Admin sets the platform default (BookingPolicy, id "platform");
 * a host can change any value for their own listing, inside POLICY_LIMITS.
 * Every booking keeps a copy of the policy it was made under, so changing the
 * rules later never changes a booking someone already paid for.
 *
 * Money is moved by people (bank transfer, JazzCash, Easypaisa), not by
 * plugpk, so "keeps 50%" means: of the advance, half stays with the host and
 * the rest is shown as a refund the host owes the driver.
 *
 * Plain synchronous code, shared by the server, the booking panel and both
 * portals, so the rule a driver reads is the rule that is applied.
 */

export interface BookingPolicyValues {
  /** A driver may cancel for a full refund until this many hours before the start. */
  freeCancelHours: number
  /** Percentage of the advance the host keeps when a driver cancels later than that. */
  lateCancelKeepPct: number
  /** Minutes after the start time a driver may still arrive before it is a no-show. */
  graceMinutes: number
  /** Percentage of the advance the host keeps on a no-show. */
  noShowKeepPct: number
  /** Minutes a host has to confirm a request before it is cancelled and refunded. */
  confirmWithinMinutes: number
}

export type PolicyKey = keyof BookingPolicyValues

/** The platform default until the Super Admin sets one ("Balanced"). */
export const DEFAULT_POLICY: BookingPolicyValues = {
  freeCancelHours: 2,
  lateCancelKeepPct: 50,
  graceMinutes: 15,
  noShowKeepPct: 100,
  confirmWithinMinutes: 120,
}

export const POLICY_LIMITS: Record<PolicyKey, { min: number; max: number; label: string; unit: string }> = {
  freeCancelHours: { min: 0, max: 72, label: 'Free cancellation until', unit: 'hours before start' },
  lateCancelKeepPct: { min: 0, max: 100, label: 'Late cancellation keeps', unit: '% of the advance' },
  graceMinutes: { min: 5, max: 60, label: 'Grace period', unit: 'minutes after start' },
  noShowKeepPct: { min: 0, max: 100, label: 'No-show keeps', unit: '% of the advance' },
  confirmWithinMinutes: { min: 15, max: 1440, label: 'Host must confirm within', unit: 'minutes' },
}

export const POLICY_KEYS = Object.keys(POLICY_LIMITS) as PolicyKey[]

/**
 * Ready-made cancellation rules a host picks with one tap instead of typing
 * numbers. "Standard" is no override at all: the platform default. The
 * confirm-within window is left to the platform in every preset.
 */
export type PolicyPreset = 'flexible' | 'standard' | 'strict'
export const PRESET_KEYS = ['freeCancelHours', 'lateCancelKeepPct', 'graceMinutes', 'noShowKeepPct'] as const satisfies readonly PolicyKey[]
export const POLICY_PRESETS: Record<PolicyPreset, { label: string; hint: string; values: Record<(typeof PRESET_KEYS)[number], number | null> }> = {
  flexible: {
    label: 'Flexible',
    hint: 'Free cancellation any time',
    values: { freeCancelHours: 0, lateCancelKeepPct: 0, graceMinutes: 30, noShowKeepPct: 50 },
  },
  standard: {
    label: 'Standard',
    hint: 'The plugpk default',
    values: { freeCancelHours: null, lateCancelKeepPct: null, graceMinutes: null, noShowKeepPct: null },
  },
  strict: {
    label: 'Strict',
    hint: 'Free until 3 hours before',
    values: { freeCancelHours: 3, lateCancelKeepPct: 100, graceMinutes: 10, noShowKeepPct: 100 },
  },
}

/** Which preset a listing's overrides match, or null when they were set by hand. */
export function presetOf(overrides: Partial<Record<PolicyKey, number | null>>): PolicyPreset | null {
  for (const key of Object.keys(POLICY_PRESETS) as PolicyPreset[]) {
    const values = POLICY_PRESETS[key].values
    if (PRESET_KEYS.every((k) => (overrides[k] ?? null) === values[k])) return key
  }
  return null
}

/** How early before the start a driver can check in. */
export const CHECK_IN_EARLY_MINUTES = 30

/** Every value a whole number inside its limits, or why not. */
export function checkPolicy(input: Partial<Record<PolicyKey, unknown>>): { ok: true; value: BookingPolicyValues } | { ok: false; message: string } {
  const value = {} as BookingPolicyValues
  for (const key of POLICY_KEYS) {
    const n = Number(input?.[key])
    const { min, max, label, unit } = POLICY_LIMITS[key]
    if (!Number.isInteger(n) || n < min || n > max) return { ok: false, message: `${label}: enter a whole number from ${min} to ${max} (${unit}).` }
    value[key] = n
  }
  return { ok: true, value }
}

/**
 * A host's overrides on top of the platform default. Null or missing values
 * fall back; anything outside the limits is ignored rather than trusted.
 */
export function mergePolicy(base: BookingPolicyValues, overrides: Partial<Record<PolicyKey, number | null>> | null | undefined): BookingPolicyValues {
  const out = { ...base }
  for (const key of POLICY_KEYS) {
    const v = overrides?.[key]
    const { min, max } = POLICY_LIMITS[key]
    if (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max) out[key] = v
  }
  return out
}

/** A booking's stored policy, or null for one made before policies existed. */
export function parsePolicy(raw: string | null | undefined): BookingPolicyValues | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<BookingPolicyValues>
    const checked = checkPolicy(parsed)
    return checked.ok ? checked.value : null
  } catch {
    return null
  }
}

/** The instant a Pakistan-time date and clock time happen (PKT is UTC+5, no daylight saving). */
export function pktInstant(date: string, time: string): number {
  return Date.parse(`${date}T${time}:00+05:00`)
}

/** When a request must be confirmed by: the policy's window, but never later than the start. */
export function confirmDeadline(policy: BookingPolicyValues, createdAt: Date, date: string, startTime: string): Date {
  return new Date(Math.min(createdAt.getTime() + policy.confirmWithinMinutes * 60_000, pktInstant(date, startTime)))
}

/**
 * Whether check-in is open now for a booking: from CHECK_IN_EARLY_MINUTES
 * before the start until its end. Used by the portal's check-in button and the
 * phone app's API, so both open it at the same moment.
 */
export function checkInWindow(booking: { date: string; startTime: string; endTime: string }, now = Date.now()): 'early' | 'open' | 'over' {
  if (now < pktInstant(booking.date, booking.startTime) - CHECK_IN_EARLY_MINUTES * 60_000) return 'early'
  if (now > pktInstant(booking.date, booking.endTime)) return 'over'
  return 'open'
}

/** The moment a confirmed booking without a check-in becomes a no-show. */
export function noShowAt(policy: BookingPolicyValues, date: string, startTime: string): number {
  return pktInstant(date, startTime) + policy.graceMinutes * 60_000
}

const keepToRefund = (fee: number, keepPct: number) => Math.max(0, Math.round((fee * (100 - keepPct)) / 100))

/**
 * What a driver gets back for cancelling now. A request the host has not yet
 * confirmed is always refunded in full; a confirmed booking is free until the
 * free-cancellation window closes, after which the host keeps their share.
 */
export function driverCancelRefund(input: {
  status: string
  fee: number
  policy: BookingPolicyValues | null
  date: string
  startTime: string
  now?: number
}): { refund: number; free: boolean } {
  if (input.status === 'pending' || !input.policy) return { refund: input.fee, free: true }
  const now = input.now ?? Date.now()
  const freeUntil = pktInstant(input.date, input.startTime) - input.policy.freeCancelHours * 3_600_000
  if (now <= freeUntil) return { refund: input.fee, free: true }
  return { refund: keepToRefund(input.fee, input.policy.lateCancelKeepPct), free: false }
}

export function noShowRefund(fee: number, policy: BookingPolicyValues): number {
  return keepToRefund(fee, policy.noShowKeepPct)
}

const hours = (h: number) => (h === 0 ? 'the start time' : `${h} hour${h === 1 ? '' : 's'} before the start`)
const span = (m: number) => (m % 60 === 0 ? `${m / 60} hour${m === 60 ? '' : 's'}` : m > 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} minutes`)

/** The policy in plain sentences, as drivers read it before booking. */
export function describePolicy(policy: BookingPolicyValues): string[] {
  return [
    `Free cancellation until ${hours(policy.freeCancelHours)}${
      policy.lateCancelKeepPct === 0
        ? ', and after that too.'
        : `; after that the host keeps ${policy.lateCancelKeepPct}% of the advance.`
    }`,
    `Arrive within ${policy.graceMinutes} minutes of your start time. After that the booking becomes a no-show${
      policy.noShowKeepPct === 0 ? ' and the advance is refunded.' : ` and the host keeps ${policy.noShowKeepPct}% of the advance.`
    }`,
    `The host confirms your request within ${span(policy.confirmWithinMinutes)} (or by your start time, if sooner); otherwise it is cancelled and your advance refunded in full.`,
  ]
}
