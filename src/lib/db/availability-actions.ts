// src/lib/db/availability-actions.ts
'use server'

import { randomUUID } from 'node:crypto'

import { revalidatePath } from 'next/cache'

import { chargerLabel, isClockTime, isDateKey, karachiNow } from '@/lib/charger-host'
import { describeUntil, karachiInstant } from '@/lib/closures'
import { checkText } from '@/lib/validate'

import { parseChargers, type ListingCharger } from './business-listing'
import { prisma } from './client'
import { loadListingFor, logActivity } from './portal-access'

/**
 * Availability, as the people at the station report it: how many ports are
 * free right now on each charger, and whether the station is open at all.
 *
 * Every export is a POST endpoint and checks, on the server, that the account
 * may change availability on this listing — its owner, or an operator given
 * Availability (portal-access.ts). Each change is written to the activity log.
 */

export interface AvailabilityResult {
  ok: boolean
  message?: string
}

const NO_ACCESS: AvailabilityResult = { ok: false, message: 'You do not have access to availability on this station.' }

/** The longest a "close now" can be set to last before it needs reopening by hand. */
const MAX_CLOSE_DAYS = 30

function refresh(businessId: string): void {
  revalidatePath(`/station/${businessId}`)
  revalidatePath('/map')
  revalidatePath('/business/availability')
  revalidatePath('/business/dashboard')
  revalidatePath('/business/schedule')
}

/**
 * "2 of 3 ports free right now" on one charger. Written into the charger list
 * with the time, compare-and-swap on the column so a charger edit or photo
 * review made a moment ago is never overwritten.
 */
export async function setFreePorts(businessId: string, chargerId: string, free: number): Promise<AvailabilityResult> {
  if (!Number.isInteger(free) || free < 0) return { ok: false, message: 'Choose how many ports are free.' }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const found = await loadListingFor(businessId, 'availability')
    if (!found) return NO_ACCESS
    const { business, actor } = found

    const chargers = parseChargers(business.chargers).map((charger, index) => ({ ...charger, id: charger.id ?? `c-legacy-${index}` }))
    const index = chargers.findIndex((charger) => charger.id === chargerId)
    const target = chargers[index]
    if (!target) return { ok: false, message: 'That charger is no longer on this station. Reload the page.' }
    const ports = Math.max(1, target.ports || 1)
    if (free > ports) return { ok: false, message: `This charger has ${ports} port${ports === 1 ? '' : 's'}.` }
    if (target.condition === 'maintenance' || target.condition === 'not-working') {
      return { ok: false, message: 'Mark the charger as working first, then say how many ports are free.' }
    }

    const next: ListingCharger[] = chargers.map((charger) =>
      charger.id === chargerId ? { ...charger, freePorts: free, freePortsAt: new Date().toISOString() } : charger,
    )
    const written = await prisma.business.updateMany({
      where: { id: business.id, chargers: business.chargers },
      data: { chargers: JSON.stringify(next) },
    })
    if (written.count === 1) {
      await logActivity(business.id, actor, 'charger.ports', `Reported ${free} of ${ports} ports free on ${chargerLabel(target, index)}`)
      refresh(business.id)
      return { ok: true }
    }
  }
  return { ok: false, message: 'This station was being changed at the same moment. Try again.' }
}

/**
 * Closes the whole station from now: on the map and its page it shows as
 * closed, and no booking can be made over the closure. The reopening time is a
 * Pakistan date and time, or absent for "until we reopen".
 */
export async function closeStationNow(
  businessId: string,
  input: { note?: string; untilDate?: string; untilTime?: string },
): Promise<AvailabilityResult> {
  const found = await loadListingFor(businessId, 'availability')
  if (!found) return NO_ACCESS
  const { business, actor } = found

  const note = checkText(input?.note ?? '', 'the reason', { max: 120 })
  if (!note.ok) return note

  const now = new Date()
  let endsAt: Date | null = null
  if (input?.untilDate || input?.untilTime) {
    if (!isDateKey(input.untilDate) || !isClockTime(input.untilTime)) return { ok: false, message: 'Choose the day and time it reopens.' }
    const until = karachiInstant(input.untilDate, input.untilTime)
    if (until.getTime() <= now.getTime() + 5 * 60 * 1000) return { ok: false, message: 'Reopening must be at least a few minutes from now.' }
    if (until.getTime() > now.getTime() + MAX_CLOSE_DAYS * 24 * 60 * 60 * 1000) {
      return { ok: false, message: `For a closure longer than ${MAX_CLOSE_DAYS} days, plan it on the Opening hours page.` }
    }
    endsAt = until
  }

  const running = await prisma.businessClosure.count({
    where: { businessId: business.id, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
  })
  if (running > 0) return { ok: false, message: 'The station is already closed. Reopen it first to change the closure.' }

  await prisma.businessClosure.create({
    data: {
      id: randomUUID(),
      businessId: business.id,
      kind: 'closed',
      startsAt: now,
      endsAt,
      note: note.value || null,
      createdById: actor.id,
      createdByName: actor.name,
    },
  })
  const pending = await prisma.chargerBooking.count({
    where: { businessId: business.id, status: { in: ['pending', 'confirmed'] }, date: { gte: karachiNow(now).date } },
  })
  await logActivity(
    business.id,
    actor,
    'station.close',
    `Closed the station ${describeUntil(endsAt?.toISOString() ?? null)}${note.value ? `: ${note.value}` : ''}`,
  )
  refresh(business.id)
  return {
    ok: true,
    message:
      pending > 0
        ? `Closed. ${pending} booking${pending === 1 ? ' is' : 's are'} still on the books — check Bookings and tell those drivers.`
        : 'Closed. Drivers now see the station as closed.',
  }
}

/** Ends every closure running now — a "close now", a holiday or a maintenance window. */
export async function reopenStation(businessId: string): Promise<AvailabilityResult> {
  const found = await loadListingFor(businessId, 'availability')
  if (!found) return NO_ACCESS
  const { business, actor } = found

  const now = new Date()
  const ended = await prisma.businessClosure.updateMany({
    where: { businessId: business.id, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    data: { endsAt: now },
  })
  if (ended.count === 0) return { ok: false, message: 'The station is already open.' }
  await logActivity(business.id, actor, 'station.reopen', 'Reopened the station')
  refresh(business.id)
  return { ok: true, message: 'Reopened. Drivers can find and book it again.' }
}
