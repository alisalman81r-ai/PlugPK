// src/lib/db/closure-queries.ts
import 'server-only'

import { isClosureKind, karachiInstant, type ActiveClosure, type ClosureKind, type ClosureSpan } from '@/lib/closures'

import { prisma } from './client'

/**
 * Reads of BusinessClosure. The writes are in availability-actions.ts and
 * schedule-actions.ts, behind the portal's permission checks.
 */

/**
 * The closure in force right now on each of these listings, if any. One query
 * for all of them: the map feed asks for every live listing at once. Where two
 * overlap, the one that lasts longest is the one a driver needs to know about.
 */
export async function getActiveClosures(businessIds: string[], now = new Date()): Promise<Map<string, ActiveClosure>> {
  const map = new Map<string, ActiveClosure>()
  if (businessIds.length === 0) return map
  const rows = await prisma.businessClosure.findMany({
    where: {
      businessId: { in: businessIds },
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }],
    },
    select: { businessId: true, kind: true, endsAt: true, note: true },
  })
  for (const row of rows) {
    const current = map.get(row.businessId)
    const lasts = (until: string | null) => (until === null ? Infinity : Date.parse(until))
    const candidate: ActiveClosure = {
      kind: isClosureKind(row.kind) ? row.kind : 'closed',
      until: row.endsAt?.toISOString() ?? null,
      note: row.note,
    }
    if (!current || lasts(candidate.until) > lasts(current.until)) map.set(row.businessId, candidate)
  }
  return map
}

/** Closures touching one Pakistan calendar day, for checking slots on it. */
export async function getClosuresOnDate(businessId: string, date: string): Promise<ClosureSpan[]> {
  const dayStart = karachiInstant(date)
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000)
  return prisma.businessClosure.findMany({
    where: {
      businessId,
      startsAt: { lt: dayEnd },
      OR: [{ endsAt: null }, { endsAt: { gt: dayStart } }],
    },
    select: { startsAt: true, endsAt: true },
  })
}

export interface ClosureView {
  id: string
  kind: ClosureKind
  startsAt: string
  endsAt: string | null
  note: string | null
  createdByName: string
  running: boolean
}

/** Closures still to come or still running, soonest first, for the portal. */
export async function getOpenClosures(businessId: string, now = new Date()): Promise<ClosureView[]> {
  const rows = await prisma.businessClosure.findMany({
    where: { businessId, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    orderBy: { startsAt: 'asc' },
    take: 50,
  })
  return rows.map((row) => ({
    id: row.id,
    kind: isClosureKind(row.kind) ? row.kind : 'closed',
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    note: row.note,
    createdByName: row.createdByName,
    running: row.startsAt.getTime() <= now.getTime(),
  }))
}
