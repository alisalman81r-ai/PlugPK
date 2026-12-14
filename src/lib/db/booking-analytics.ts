// src/lib/db/booking-analytics.ts
import 'server-only'

import { karachiNow, toMinutes } from '@/lib/charger-host'
import { closedMinutesOn } from '@/lib/closures'
import { billFor } from '@/lib/pricing'
import { hoursOn, parseWeek, WEEK_DAYS, weekdayOf, type WeekDay } from '@/lib/weekly-hours'

import { parseChargers } from './business-listing'
import { prisma } from './client'
import { getHostSettings } from './host-queries'

/**
 * What a station's bookings add up to over a period, counted from the
 * booking rows themselves — nothing here is estimated from page views.
 *
 *   served       completed, charging now, or confirmed on a day already past
 *                (a host who never pressed "Charge done" still charged them)
 *   energy       kWh of served bookings, as planned at booking
 *   revenue      each served booking at the price and minimum charge it was
 *                made on — an estimate, since plugpk does not see the bill
 *   utilisation  booked minutes over open minutes × ports, open minutes
 *                following the week and leaving out closures
 *   peak hours   served bookings by the hour they start
 */

export const ANALYTICS_RANGES = [7, 30, 90] as const
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number]

export interface BookingAnalytics {
  days: number
  from: string
  to: string
  totals: { bookings: number; served: number; completed: number; noShows: number; cancelled: number; declined: number }
  energyKwh: number
  revenue: number
  /** Advances on served bookings, which the host has already received. */
  advances: number
  utilisation: number | null
  bookedMinutes: number
  openMinutes: number
  /** Ports across all chargers: capacity is openMinutes × ports. */
  ports: number
  /** Served bookings by start hour, 0–23. */
  byHour: number[]
  /** Served bookings by weekday. */
  byWeekday: Record<WeekDay, number>
  /** Served bookings per day, oldest first, for the trend line. */
  byDay: { date: string; bookings: number; energyKwh: number }[]
}

const DAY_MS = 24 * 60 * 60 * 1000

export async function getBookingAnalytics(businessId: string, days: number): Promise<BookingAnalytics> {
  const today = karachiNow().date
  const fromMs = Date.parse(`${today}T00:00:00Z`) - (days - 1) * DAY_MS
  const from = new Date(fromMs).toISOString().slice(0, 10)
  const dates = Array.from({ length: days }, (_, i) => new Date(fromMs + i * DAY_MS).toISOString().slice(0, 10))

  const [rows, business, settings, closures] = await Promise.all([
    prisma.chargerBooking.findMany({
      where: { businessId, date: { gte: from, lte: today } },
      select: {
        date: true,
        startTime: true,
        endTime: true,
        status: true,
        durationMinutes: true,
        energyKwh: true,
        pricePerKwh: true,
        minimumCharge: true,
        fee: true,
      },
    }),
    prisma.business.findUnique({ where: { id: businessId }, select: { chargers: true, weeklyHours: true } }),
    getHostSettings(businessId),
    prisma.businessClosure.findMany({
      where: { businessId, startsAt: { lt: new Date(Date.parse(`${today}T00:00:00Z`) + DAY_MS) }, OR: [{ endsAt: null }, { endsAt: { gt: new Date(fromMs - 5 * 3600e3) } }] },
      select: { startsAt: true, endsAt: true },
    }),
  ])

  const isServed = (row: (typeof rows)[number]) =>
    row.status === 'completed' || row.status === 'active' || (row.status === 'confirmed' && row.date < today)
  const served = rows.filter(isServed)

  const byHour = Array.from({ length: 24 }, () => 0)
  const byWeekday = Object.fromEntries(WEEK_DAYS.map((day) => [day, 0])) as Record<WeekDay, number>
  const perDay = new Map(dates.map((date) => [date, { bookings: 0, energyKwh: 0 }]))
  let energy = 0
  let revenue = 0
  let advances = 0
  let bookedMinutes = 0
  for (const row of served) {
    const minutes = row.durationMinutes ?? toMinutes(row.endTime) - toMinutes(row.startTime)
    bookedMinutes += Math.max(0, minutes)
    energy += row.energyKwh ?? 0
    revenue += billFor(row.energyKwh ?? 0, row.pricePerKwh, { minimumCharge: row.minimumCharge ?? 0 }) ?? 0
    advances += row.fee ?? 0
    byHour[Math.min(23, Math.floor(toMinutes(row.startTime) / 60))]! += 1
    byWeekday[weekdayOf(row.date)] += 1
    const day = perDay.get(row.date)
    if (day) {
      day.bookings += 1
      day.energyKwh += row.energyKwh ?? 0
    }
  }

  // Capacity: every port, for every open minute of every day, less closures.
  const ports = parseChargers(business?.chargers).reduce((sum, charger) => sum + Math.max(1, charger.ports || 1), 0)
  const week = parseWeek(business?.weeklyHours)
  let openMinutes = 0
  for (const date of dates) {
    const hours = week ? hoursOn(week, date) : { openTime: settings.openTime, closeTime: settings.closeTime }
    if (!hours) continue
    const open = toMinutes(hours.openTime)
    const close = toMinutes(hours.closeTime)
    const shut = closedMinutesOn(date, closures).reduce((sum, span) => sum + Math.max(0, Math.min(close, span.end) - Math.max(open, span.start)), 0)
    openMinutes += Math.max(0, close - open - shut)
  }
  const capacity = openMinutes * ports

  return {
    days,
    from,
    to: today,
    totals: {
      bookings: rows.filter((row) => row.status !== 'declined').length,
      served: served.length,
      completed: rows.filter((row) => row.status === 'completed').length,
      noShows: rows.filter((row) => row.status === 'no-show').length,
      cancelled: rows.filter((row) => row.status === 'cancelled').length,
      declined: rows.filter((row) => row.status === 'declined').length,
    },
    energyKwh: Math.round(energy * 10) / 10,
    revenue: Math.round(revenue),
    advances,
    utilisation: capacity > 0 ? Math.min(1, bookedMinutes / capacity) : null,
    bookedMinutes,
    openMinutes,
    ports,
    byHour,
    byWeekday,
    byDay: dates.map((date) => ({ date, ...perDay.get(date)! })),
  }
}
