// src/lib/pricing.ts
import { isClockTime, isDateKey, toMinutes } from './charger-host'

/**
 * What charging costs at a partner station, beyond the one price per kWh:
 * prices for times of day (an evening peak), a minimum charge per session, an
 * overstay fee once a booking's time is up, and a price change scheduled for
 * a date. One plain module, so the Pricing page, the booking panel, the public
 * listing and the booking that records the price all agree.
 *
 * The base price per kWh and the booking advance stay in HostSettings; these
 * are kept beside them (HostPricing).
 */

export interface TimePrice {
  /** Start and end, "18:00"–"22:00"; the window is [from, to). */
  from: string
  to: string
  pricePerKwh: number
  /** A word for drivers: "Evening peak". */
  label: string
}

export interface PricingExtras {
  minimumCharge: number
  idleFeePerMinute: number
  /** Minutes after the booking ends before the overstay fee starts. */
  idleGraceMinutes: number
  timePrices: TimePrice[]
  /** A new base price, and the day it takes over. Both or neither. */
  nextPricePerKwh: number | null
  nextPriceFrom: string | null
}

export const DEFAULT_PRICING: PricingExtras = {
  minimumCharge: 0,
  idleFeePerMinute: 0,
  idleGraceMinutes: 10,
  timePrices: [],
  nextPricePerKwh: null,
  nextPriceFrom: null,
}

export const MAX_TIME_PRICES = 4
export const MAX_MINIMUM_CHARGE = 20000
export const MAX_IDLE_FEE = 100
export const GRACE_OPTIONS = [0, 5, 10, 15, 30] as const

/** The charge the pricing form's example works out ("30 kWh at the standard price comes to …"). */
export const SAMPLE_KWH = 30

/** The stored JSON column, checked; a malformed one reads as no windows. */
export function parseTimePrices(value: unknown): TimePrice[] {
  let list: unknown = value
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .filter(
      (item): item is TimePrice =>
        item &&
        typeof item === 'object' &&
        isClockTime((item as TimePrice).from) &&
        isClockTime((item as TimePrice).to) &&
        Number.isInteger((item as TimePrice).pricePerKwh),
    )
    .map((item) => ({ from: item.from, to: item.to, pricePerKwh: item.pricePerKwh, label: String(item.label ?? '').slice(0, 40) }))
    .slice(0, MAX_TIME_PRICES)
}

/**
 * Time windows from the Pricing page, checked: real times, start before end,
 * no two overlapping, a sensible price each. Sorted by start.
 */
export function checkTimePrices(input: unknown, maxPrice: number): { ok: true; value: TimePrice[] } | { ok: false; message: string } {
  if (!Array.isArray(input)) return { ok: true, value: [] }
  if (input.length > MAX_TIME_PRICES) return { ok: false, message: `Up to ${MAX_TIME_PRICES} time-of-day prices.` }
  const windows: TimePrice[] = []
  for (const raw of input) {
    const item = raw as Partial<TimePrice>
    if (!isClockTime(item?.from) || !isClockTime(item?.to)) return { ok: false, message: 'Give every time-of-day price a start and an end.' }
    if (toMinutes(item.to) <= toMinutes(item.from)) return { ok: false, message: 'A time-of-day price must end after it starts (no windows past midnight).' }
    const price = Number(item.pricePerKwh)
    if (!Number.isInteger(price) || price < 1 || price > maxPrice) {
      return { ok: false, message: `Time-of-day prices are whole rupees between 1 and ${maxPrice}.` }
    }
    windows.push({ from: item.from, to: item.to, pricePerKwh: price, label: String(item.label ?? '').trim().slice(0, 40) })
  }
  windows.sort((a, b) => toMinutes(a.from) - toMinutes(b.from))
  for (let i = 1; i < windows.length; i += 1) {
    if (toMinutes(windows[i]!.from) < toMinutes(windows[i - 1]!.to)) return { ok: false, message: 'Two time-of-day prices overlap. Make them follow one another.' }
  }
  return { ok: true, value: windows }
}

/** The base price on a day: the scheduled one once its day has come. */
export function basePriceOn(base: number | null, extras: PricingExtras, date: string): number | null {
  if (extras.nextPricePerKwh !== null && extras.nextPriceFrom && isDateKey(date) && date >= extras.nextPriceFrom) return extras.nextPricePerKwh
  return base
}

/** The price per kWh for a charge starting at this day and time. */
export function priceAt(base: number | null, extras: PricingExtras, date: string, time: string): number | null {
  const minutes = toMinutes(time)
  const window = extras.timePrices.find((item) => minutes >= toMinutes(item.from) && minutes < toMinutes(item.to))
  return window ? window.pricePerKwh : basePriceOn(base, extras, date)
}

/** A bill for this many kWh at this price, never under the minimum charge. */
export function billFor(kwh: number, pricePerKwh: number | null, extras: Pick<PricingExtras, 'minimumCharge'>): number | null {
  if (pricePerKwh === null) return null
  return Math.max(extras.minimumCharge, Math.round(kwh * pricePerKwh))
}
