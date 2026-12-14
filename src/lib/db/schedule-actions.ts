// src/lib/db/schedule-actions.ts
'use server'

import { randomUUID } from 'node:crypto'

import { revalidatePath } from 'next/cache'

import { isClockTime, isDateKey, karachiNow, toMinutes } from '@/lib/charger-host'
import { CLOSURE_LABEL, isClosureKind, karachiInstant } from '@/lib/closures'
import { checkText } from '@/lib/validate'
import { checkWeek, DAY_LABEL, describeDay, WEEK_DAYS } from '@/lib/weekly-hours'

import { prisma } from './client'
import { loadListingFor, logActivity } from './portal-access'

/**
 * The Opening hours page: the listing's week, and the closures planned ahead —
 * holidays, maintenance windows, temporary closures.
 *
 * Every export is a POST endpoint and checks, on the server, that the account
 * may change the schedule on this listing — its owner, or an operator given
 * Opening hours (portal-access.ts). Each change is written to the activity log.
 */

export interface ScheduleResult {
  ok: boolean
  message?: string
}

const NO_ACCESS: ScheduleResult = { ok: false, message: 'You do not have access to the opening hours on this station.' }

const DAY_MS = 24 * 60 * 60 * 1000
/** How far ahead a closure can be planned, and the longest one can run. */
const MAX_AHEAD_DAYS = 366
const MAX_LENGTH_DAYS = 90

function refresh(businessId: string): void {
  revalidatePath(`/station/${businessId}`)
  revalidatePath('/map')
  revalidatePath('/business/schedule')
  revalidatePath('/business/availability')
  revalidatePath('/business/bookings')
}

export async function saveWeeklyHours(businessId: string, week: unknown): Promise<ScheduleResult> {
  const found = await loadListingFor(businessId, 'schedule')
  if (!found) return NO_ACCESS
  const checked = checkWeek(week)
  if (!checked.ok) return checked

  await prisma.business.update({ where: { id: found.business.id }, data: { weeklyHours: JSON.stringify(checked.value) } })
  const summary = checked.value.is24Hours
    ? 'Set the station to open 24 hours'
    : `Updated the opening hours (${WEEK_DAYS.map((day) => `${DAY_LABEL[day].slice(0, 3)} ${describeDay(checked.value, day)}`).join(', ')})`
  await logActivity(found.business.id, found.actor, 'schedule.hours', summary)
  refresh(found.business.id)
  return { ok: true, message: 'Saved. Drivers see these hours, and bookings follow them.' }
}

export interface ClosureInput {
  kind: string
  /** First day, YYYY-MM-DD (Pakistan). */
  fromDate: string
  /** Last day, inclusive. For whole-day closures. */
  toDate?: string
  /** For a maintenance window on one day. */
  startTime?: string
  endTime?: string
  note?: string
}

/**
 * Plans a closure. A holiday or a temporary closure runs over whole days, from
 * the first day to the last inclusive; a maintenance window is a span of hours
 * on one day. Bookings that would overlap it are refused from now on; ones
 * already made are counted so the host can tell those drivers.
 */
export async function addClosure(businessId: string, input: ClosureInput): Promise<ScheduleResult> {
  const found = await loadListingFor(businessId, 'schedule')
  if (!found) return NO_ACCESS
  const { business, actor } = found

  if (!isClosureKind(input?.kind)) return { ok: false, message: 'Choose what kind of closure this is.' }
  if (!isDateKey(input.fromDate)) return { ok: false, message: 'Choose the day it starts.' }
  const note = checkText(input.note ?? '', 'the note', { max: 120 })
  if (!note.ok) return note

  let startsAt: Date
  let endsAt: Date
  if (input.kind === 'maintenance') {
    if (!isClockTime(input.startTime) || !isClockTime(input.endTime)) return { ok: false, message: 'Choose the start and end of the window.' }
    if (toMinutes(input.endTime) <= toMinutes(input.startTime)) return { ok: false, message: 'The window must end after it starts.' }
    startsAt = karachiInstant(input.fromDate, input.startTime)
    endsAt = karachiInstant(input.fromDate, input.endTime)
  } else {
    const toDate = input.toDate || input.fromDate
    if (!isDateKey(toDate) || toDate < input.fromDate) return { ok: false, message: 'The last day must be on or after the first.' }
    startsAt = karachiInstant(input.fromDate)
    endsAt = new Date(karachiInstant(toDate).getTime() + DAY_MS)
  }

  const now = new Date()
  const today = karachiNow(now).date
  if (input.fromDate < today) return { ok: false, message: 'Choose today or a later day.' }
  if (endsAt.getTime() <= now.getTime()) return { ok: false, message: 'That time has already passed.' }
  if (startsAt.getTime() > now.getTime() + MAX_AHEAD_DAYS * DAY_MS) return { ok: false, message: 'Closures can be planned up to a year ahead.' }
  if (endsAt.getTime() - startsAt.getTime() > MAX_LENGTH_DAYS * DAY_MS) {
    return { ok: false, message: `A closure can last up to ${MAX_LENGTH_DAYS} days.` }
  }

  await prisma.businessClosure.create({
    data: {
      id: randomUUID(),
      businessId: business.id,
      kind: input.kind,
      startsAt,
      endsAt,
      note: note.value || null,
      createdById: actor.id,
      createdByName: actor.name,
    },
  })

  // Bookings already made inside it: the host should tell those drivers.
  const lastDay = new Date(endsAt.getTime() - 1)
  const affected = await prisma.chargerBooking.count({
    where: {
      businessId: business.id,
      status: { in: ['pending', 'confirmed'] },
      date: { gte: karachiNow(startsAt).date, lte: karachiNow(lastDay).date },
    },
  })
  const when =
    input.kind === 'maintenance'
      ? `${input.fromDate} ${input.startTime}–${input.endTime}`
      : input.toDate && input.toDate !== input.fromDate
        ? `${input.fromDate} to ${input.toDate}`
        : input.fromDate
  await logActivity(business.id, actor, 'schedule.closure', `Planned ${CLOSURE_LABEL[input.kind].toLowerCase()}: ${when}${note.value ? ` (${note.value})` : ''}`)
  refresh(business.id)
  return {
    ok: true,
    message:
      affected > 0
        ? `Planned. ${affected} booking${affected === 1 ? ' falls' : 's fall'} on ${affected === 1 ? 'that day' : 'those days'} — check Bookings and tell those drivers.`
        : 'Planned. Drivers cannot book over it.',
  }
}

export async function removeClosure(businessId: string, closureId: string): Promise<ScheduleResult> {
  const found = await loadListingFor(businessId, 'schedule')
  if (!found) return NO_ACCESS
  const closure = await prisma.businessClosure.findFirst({
    where: { id: String(closureId ?? ''), businessId: found.business.id },
    select: { id: true, kind: true, startsAt: true },
  })
  if (!closure) return { ok: false, message: 'That closure no longer exists. Reload the page.' }

  // A closure already running is ended now rather than erased, so the record of it stays.
  const now = new Date()
  if (closure.startsAt.getTime() <= now.getTime()) {
    await prisma.businessClosure.update({ where: { id: closure.id }, data: { endsAt: now } })
  } else {
    await prisma.businessClosure.delete({ where: { id: closure.id } })
  }
  const label = isClosureKind(closure.kind) ? CLOSURE_LABEL[closure.kind].toLowerCase() : 'closure'
  await logActivity(found.business.id, found.actor, 'schedule.closure.remove', `Removed a planned ${label}`)
  refresh(found.business.id)
  return { ok: true }
}
