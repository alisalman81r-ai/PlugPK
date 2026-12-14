// src/lib/db/booking-sweep.ts
import 'server-only'

import { noShowAt, noShowRefund, parsePolicy } from '@/lib/booking-policy'
import { karachiNow } from '@/lib/charger-host'

import { prisma } from './client'

/**
 * The two automatic steps of the workflow:
 *
 *   - a Pending request not confirmed by its deadline is cancelled, and the
 *     whole advance shown as owed back to the driver;
 *   - a Confirmed booking with no check-in by its start time plus the grace
 *     period becomes a No-show, refunded by the policy's no-show share.
 *
 * There is no background job: this runs before anything reads bookings or
 * free times (the portals, My bookings, the booking panel, live status), so
 * a lapsed booking is settled the moment anyone could see it, and its slot is
 * free before anyone else tries to book it. Each update is conditional on the
 * status still being the one read, so two sweeps at once cannot double-apply.
 *
 * Only bookings made under a policy are moved. Ones made before policies
 * existed are left exactly as they are for the host to settle by hand.
 */
export async function sweepBookings(now = new Date()): Promise<void> {
  try {
    const today = karachiNow(now).date
    const [lapsed, started] = await Promise.all([
      prisma.chargerBooking.findMany({
        where: { status: 'pending', confirmBy: { lt: now }, policy: { not: null } },
        select: { id: true, fee: true },
        // Oldest-overdue first, so if more than the cap are due, the longest
        // waiting are cleared this pass and the rest on the next one.
        orderBy: { confirmBy: 'asc' },
        take: 500,
      }),
      prisma.chargerBooking.findMany({
        where: { status: 'confirmed', date: { lte: today }, policy: { not: null } },
        select: { id: true, fee: true, date: true, startTime: true, policy: true },
        orderBy: [{ date: 'asc' }, { startTime: 'asc' }],
        take: 500,
      }),
    ])

    for (const row of lapsed) {
      await prisma.chargerBooking.updateMany({
        where: { id: row.id, status: 'pending' },
        data: { status: 'cancelled', cancelledBy: 'system', refundDue: row.fee, decidedAt: now, hostNote: 'The host did not confirm in time.' },
      })
    }
    for (const row of started) {
      const policy = parsePolicy(row.policy)
      if (!policy || noShowAt(policy, row.date, row.startTime) > now.getTime()) continue
      await prisma.chargerBooking.updateMany({
        where: { id: row.id, status: 'confirmed' },
        data: { status: 'no-show', refundDue: noShowRefund(row.fee, policy), decidedAt: now },
      })
    }
  } catch (error) {
    // Never take a page down over housekeeping; the next read tries again.
    console.error('[bookings] sweep failed', error)
  }
}
