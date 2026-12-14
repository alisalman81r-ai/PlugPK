// src/lib/db/pricing-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { DEFAULT_HOST_SETTINGS, isDateKey, karachiNow, MAX_BOOKING_FEE, MAX_PRICE_PER_KWH } from '@/lib/charger-host'
import {
  checkTimePrices,
  GRACE_OPTIONS,
  MAX_IDLE_FEE,
  MAX_MINIMUM_CHARGE,
  type PricingExtras,
  type TimePrice,
} from '@/lib/pricing'

import { prisma } from './client'
import { getHostSettings, getPricing } from './host-queries'
import { loadListingFor, logActivity } from './portal-access'

/**
 * The Pricing page: the base price and booking advance (kept in HostSettings)
 * and everything beside them (HostPricing). One POST endpoint, checked on the
 * server against the Pricing permission, and written to the activity log.
 */

export interface PricingResult {
  ok: boolean
  message?: string
}

export interface PricingInput {
  pricePerKwh: number | null
  bookingFee: number
  minimumCharge: number
  idleFeePerMinute: number
  idleGraceMinutes: number
  timePrices: TimePrice[]
  nextPricePerKwh: number | null
  nextPriceFrom: string | null
}

const rs = (value: number | null) => (value === null ? 'no price' : `Rs ${value.toLocaleString('en-PK')}`)

function wholeRupees(value: unknown, max: number, min = 0): number | null {
  const n = Number(value)
  return Number.isInteger(n) && n >= min && n <= max ? n : null
}

export async function savePricing(businessId: string, input: PricingInput): Promise<PricingResult> {
  const found = await loadListingFor(businessId, 'pricing')
  if (!found) return { ok: false, message: 'You do not have access to pricing on this station.' }
  const { business, actor } = found

  const price = input?.pricePerKwh === null || input?.pricePerKwh === undefined ? null : wholeRupees(input.pricePerKwh, MAX_PRICE_PER_KWH, 1)
  if (input?.pricePerKwh !== null && input?.pricePerKwh !== undefined && price === null) {
    return { ok: false, message: `Enter the price per unit as whole rupees, between 1 and ${MAX_PRICE_PER_KWH}.` }
  }
  const fee = wholeRupees(input?.bookingFee ?? 0, MAX_BOOKING_FEE)
  if (fee === null) return { ok: false, message: `Enter the booking advance in whole rupees, up to ${MAX_BOOKING_FEE.toLocaleString()}.` }
  const minimumCharge = wholeRupees(input?.minimumCharge ?? 0, MAX_MINIMUM_CHARGE)
  if (minimumCharge === null) return { ok: false, message: `The minimum charge is whole rupees, up to ${MAX_MINIMUM_CHARGE.toLocaleString()}.` }
  const idleFee = wholeRupees(input?.idleFeePerMinute ?? 0, MAX_IDLE_FEE)
  if (idleFee === null) return { ok: false, message: `The overstay fee is whole rupees a minute, up to ${MAX_IDLE_FEE}.` }
  const grace = Number(input?.idleGraceMinutes ?? 10)
  if (!(GRACE_OPTIONS as readonly number[]).includes(grace)) return { ok: false, message: 'Choose the grace time before the overstay fee.' }
  const windows = checkTimePrices(input?.timePrices ?? [], MAX_PRICE_PER_KWH)
  if (!windows.ok) return windows

  let nextPrice: number | null = null
  let nextFrom: string | null = null
  if (input?.nextPricePerKwh !== null && input?.nextPricePerKwh !== undefined) {
    nextPrice = wholeRupees(input.nextPricePerKwh, MAX_PRICE_PER_KWH, 1)
    if (nextPrice === null) return { ok: false, message: `The new price is whole rupees, between 1 and ${MAX_PRICE_PER_KWH}.` }
    if (!isDateKey(input.nextPriceFrom)) return { ok: false, message: 'Choose the day the new price starts.' }
    if (input.nextPriceFrom <= karachiNow().date) return { ok: false, message: 'The new price must start tomorrow or later. To change it today, edit the price per unit.' }
    nextFrom = input.nextPriceFrom
  }

  const [before, beforeExtras] = await Promise.all([getHostSettings(business.id), getPricing(business.id)])
  if (before.bookingEnabled && price === null) return { ok: false, message: 'Bookings are on, so the station needs a price per unit.' }
  if (before.bookingEnabled && fee < 1) return { ok: false, message: 'Bookings are on, so set the advance a driver pays.' }

  const extras: PricingExtras = {
    minimumCharge,
    idleFeePerMinute: idleFee,
    idleGraceMinutes: grace,
    timePrices: windows.value,
    nextPricePerKwh: nextPrice,
    nextPriceFrom: nextFrom,
  }
  await prisma.$transaction([
    prisma.hostSettings.upsert({
      where: { businessId: business.id },
      create: { businessId: business.id, ...DEFAULT_HOST_SETTINGS, pricePerKwh: price, bookingFee: fee },
      update: { pricePerKwh: price, bookingFee: fee },
    }),
    prisma.hostPricing.upsert({
      where: { businessId: business.id },
      create: { businessId: business.id, ...extras, timePrices: JSON.stringify(extras.timePrices) },
      update: { ...extras, timePrices: JSON.stringify(extras.timePrices) },
    }),
  ])

  const changes: string[] = []
  if (before.pricePerKwh !== price) changes.push(`price ${rs(before.pricePerKwh)} → ${rs(price)} per kWh`)
  if (before.bookingFee !== fee) changes.push(`advance ${rs(before.bookingFee)} → ${rs(fee)}`)
  if (beforeExtras.minimumCharge !== minimumCharge) changes.push(`minimum charge ${rs(minimumCharge)}`)
  if (beforeExtras.idleFeePerMinute !== idleFee || beforeExtras.idleGraceMinutes !== grace) {
    changes.push(idleFee ? `overstay fee Rs ${idleFee}/min after ${grace} min` : 'no overstay fee')
  }
  if (JSON.stringify(beforeExtras.timePrices) !== JSON.stringify(extras.timePrices)) {
    changes.push(
      extras.timePrices.length
        ? `time prices ${extras.timePrices.map((w) => `${w.from}–${w.to} ${rs(w.pricePerKwh)}`).join(', ')}`
        : 'no time-of-day prices',
    )
  }
  if (beforeExtras.nextPricePerKwh !== nextPrice || beforeExtras.nextPriceFrom !== nextFrom) {
    changes.push(nextPrice ? `${rs(nextPrice)} per kWh from ${nextFrom}` : 'no scheduled price change')
  }
  if (changes.length > 0) await logActivity(business.id, actor, 'pricing.update', `Changed ${changes.join(', ')}`)

  revalidatePath(`/station/${business.id}`)
  revalidatePath('/map')
  revalidatePath('/business/pricing')
  revalidatePath('/business/bookings')
  return { ok: true, message: 'Saved. Drivers see the new prices, and new bookings use them.' }
}
