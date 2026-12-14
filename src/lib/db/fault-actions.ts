// src/lib/db/fault-actions.ts
'use server'

import { randomUUID } from 'node:crypto'

import { revalidatePath } from 'next/cache'

import { chargerLabel } from '@/lib/charger-host'
import { FAULT_CATEGORIES, OPEN_FAULT_STATUSES, type FaultCategory, type FaultStatus } from '@/lib/charger-status'
import { isSampleListing } from '@/lib/sample-listings'
import { checkText } from '@/lib/validate'

import { getAdminActor } from './admin-access'
import { logAdminAction } from './audit'
import { parseVenue } from './booking-core'
import { prisma } from './client'
import { loadListingFor, logActivity } from './portal-access'
import { getBusinessAsStation, getStationById } from './queries'
import { checkLimits, retryMessage } from './rate-limit'
import { getSessionUserId } from './session'
import { recordSiteEvent } from './site-events'

/**
 * Drivers reporting a charger that is not working properly, and the people
 * running it handling those reports.
 *
 * A report is a driver's word, not a verdict: the station page says "a driver
 * reported a problem" with the time, and only the host (or the team, for its
 * own stations) can mark the charger out of service. One account can report a
 * given charger once a day, and a handful of chargers an hour.
 */

export interface FaultResult {
  ok: boolean
  message?: string
}

/** How each outcome reads in a listing's activity log. */
const FAULT_ACTIVITY: Record<FaultStatus, string> = {
  open: 'Reopened a fault report',
  acknowledged: 'Started looking into a fault report',
  resolved: 'Marked a fault report fixed',
  dismissed: 'Closed a fault report as not a fault',
}

function refreshFaults(venue: { kind: 'business' | 'station'; id: string }, slug?: string): void {
  revalidatePath(`/station/${slug ?? venue.id}`)
  revalidatePath('/map')
  revalidatePath('/business/faults')
  revalidatePath('/business/dashboard')
  revalidatePath('/admin/faults')
  revalidatePath('/dashboard/history')
}

export async function reportChargerFault(input: {
  venue: string
  chargerId: string
  category: FaultCategory
  note?: string
}): Promise<FaultResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to report a problem.' }

  const venue = parseVenue(input?.venue)
  if (!venue) return { ok: false, message: 'That charger could not be found. Reload the page.' }
  if (venue.kind === 'station' && isSampleListing(venue.id)) {
    return { ok: false, message: 'This is a sample listing, not a real site.' }
  }
  if (!FAULT_CATEGORIES.includes(input?.category)) return { ok: false, message: 'Choose what is wrong.' }
  const note = checkText(input?.note ?? '', 'what happened', { max: 500, required: input.category === 'other' })
  if (!note.ok) return note

  // The charger must be one the driver can see on this listing's page.
  const station = venue.kind === 'station' ? await getStationById(venue.id) : await getBusinessAsStation(venue.id)
  const index = station?.connectors.findIndex((connector) => connector.id === input.chargerId) ?? -1
  const connector = index >= 0 ? station?.connectors[index] : undefined
  if (!station || !connector) return { ok: false, message: 'That charger is no longer on this listing. Reload the page.' }

  const venueField = venue.kind === 'station' ? { stationId: venue.id } : { businessId: venue.id }
  const recent = await prisma.chargerFaultReport.findFirst({
    where: { ...venueField, chargerId: connector.id, userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    select: { id: true },
  })
  if (recent) return { ok: false, message: 'You reported this charger in the last day. The host has been told.' }

  const limit = await checkLimits([{ key: `fault:user:${userId}`, limit: 5, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many reports') }

  await prisma.chargerFaultReport.create({
    data: {
      id: randomUUID(),
      ...venueField,
      chargerId: connector.id,
      chargerLabel: chargerLabel({ connectorType: connector.type, maxPowerKw: connector.maxPowerKw }, index),
      userId,
      category: input.category,
      note: note.value || null,
    },
  })
  await recordSiteEvent({
    userId,
    type: 'charger.fault.report',
    targetType: venue.kind,
    targetId: venue.id,
    summary: (who) => `${who} reported a problem with a charger at ${station.name}`,
  })
  refreshFaults(venue, station.slug)
  return { ok: true }
}

/**
 * The host moves a report along: acknowledged (looking into it), resolved
 * (fixed) or dismissed (not a fault). Closing one needs a note, which the
 * driver who reported it reads.
 */
export async function updateFaultReport(reportId: string, status: FaultStatus, note?: string): Promise<FaultResult> {
  if (!['acknowledged', 'resolved', 'dismissed'].includes(status)) return { ok: false, message: 'Choose what to do with this report.' }
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again to manage reports.' }

  const report = await prisma.chargerFaultReport.findUnique({
    where: { id: String(reportId ?? '') },
    select: { id: true, status: true, stationId: true, businessId: true, station: { select: { slug: true } } },
  })
  if (!report) return { ok: false, message: 'That report no longer exists.' }
  // A listing's reports are handled by its owner or an operator they gave
  // Availability to (the same permission that takes a charger out of
  // service); the plugpk team handles its own stations and may step in on any
  // listing.
  const host = report.businessId ? await loadListingFor(report.businessId, 'availability') : null
  const actor = host ? null : await getAdminActor()
  if (!host && !actor) return { ok: false, message: 'That report is not yours to manage.' }
  if (!OPEN_FAULT_STATUSES.includes(report.status as FaultStatus)) return { ok: false, message: 'This report is already closed.' }

  const hostNote = typeof note === 'string' ? note.trim().slice(0, 300) : ''
  if (status !== 'acknowledged' && !hostNote) {
    return { ok: false, message: status === 'resolved' ? 'Say what was fixed — the driver who reported it will see this.' : 'Say why this is being closed.' }
  }

  await prisma.chargerFaultReport.update({
    where: { id: report.id },
    data: {
      status,
      ...(hostNote ? { hostNote } : {}),
      ...(status === 'acknowledged' ? {} : { resolvedAt: new Date() }),
    },
  })
  if (host) {
    // In the listing's activity log, so the owner can see which of their team handled it.
    await logActivity(host.business.id, host.actor, `fault.${status}`, `${FAULT_ACTIVITY[status]}${hostNote ? `: ${hostNote}` : ''}`)
  } else if (actor) {
    await logAdminAction(actor, `fault.${status}`, report.stationId ? 'station' : 'business', report.stationId ?? report.businessId, hostNote || undefined)
  }
  const venue = report.stationId ? { kind: 'station' as const, id: report.stationId } : { kind: 'business' as const, id: report.businessId ?? '' }
  refreshFaults(venue, report.station?.slug)
  return { ok: true }
}
