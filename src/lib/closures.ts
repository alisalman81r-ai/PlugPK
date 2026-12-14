// src/lib/closures.ts

/**
 * When a charger listing is closed — the rules shared by the portal, the
 * public listing and the booking checks, so "closed" means the same thing in
 * every one of them.
 *
 * A closure is a span of real time [startsAt, endsAt), endsAt null meaning
 * "until someone reopens it". Bookings are kept as a Pakistan calendar date
 * and wall-clock times (charger-host.ts), so this module converts between the
 * two; Pakistan is UTC+5 all year, with no daylight saving, so the conversion
 * is a fixed offset.
 */

export type ClosureKind = 'closed' | 'holiday' | 'maintenance'

export const CLOSURE_KINDS: ClosureKind[] = ['closed', 'holiday', 'maintenance']

export const CLOSURE_LABEL: Record<ClosureKind, string> = {
  closed: 'Temporarily closed',
  holiday: 'Holiday',
  maintenance: 'Maintenance',
}

export function isClosureKind(value: unknown): value is ClosureKind {
  return typeof value === 'string' && (CLOSURE_KINDS as string[]).includes(value)
}

/** What a driver is told about a closure in force. */
export interface ActiveClosure {
  kind: ClosureKind
  /** ISO time it ends, or null when it is open-ended. */
  until: string | null
  note: string | null
}

const OFFSET_MS = 5 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

/** A Pakistan date and wall-clock time as an instant. "2026-11-20", "18:30". */
export function karachiInstant(date: string, time = '00:00'): Date {
  return new Date(Date.parse(`${date}T${time}:00Z`) - OFFSET_MS)
}

/** An instant as a Pakistan date and time, for form fields. */
export function karachiParts(at: Date): { date: string; time: string } {
  const shifted = new Date(at.getTime() + OFFSET_MS).toISOString()
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) }
}

export interface ClosureSpan {
  startsAt: Date
  endsAt: Date | null
}

export function isRunning(closure: ClosureSpan, now = new Date()): boolean {
  return closure.startsAt.getTime() <= now.getTime() && (closure.endsAt === null || closure.endsAt.getTime() > now.getTime())
}

/**
 * The parts of a Pakistan calendar day that closures cover, as minutes past
 * midnight [start, end) — the same shape bookings use, so a closure can be
 * checked against slots with the same overlap arithmetic.
 */
export function closedMinutesOn(date: string, closures: ClosureSpan[]): { start: number; end: number }[] {
  const dayStart = karachiInstant(date).getTime()
  const dayEnd = dayStart + DAY_MS
  const out: { start: number; end: number }[] = []
  for (const closure of closures) {
    const from = Math.max(closure.startsAt.getTime(), dayStart)
    const to = Math.min(closure.endsAt?.getTime() ?? Infinity, dayEnd)
    if (to <= from) continue
    out.push({ start: Math.floor((from - dayStart) / 60000), end: Math.ceil((to - dayStart) / 60000) })
  }
  return out
}

const WHEN = new Intl.DateTimeFormat('en-PK', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' })
const WHEN_TIME = new Intl.DateTimeFormat('en-PK', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Karachi' })

/**
 * A planned closure as one line for the host: "Tue 17 Nov, 2:00 pm – 4:00 pm",
 * "Tue 17 Nov – Thu 19 Nov, all day", "From …— until reopened". Shared by the
 * portal's ScheduleManager and the phone app's API.
 */
export function describeClosure(closure: { startsAt: string; endsAt: string | null }): string {
  const start = new Date(closure.startsAt)
  if (!closure.endsAt) return `From ${WHEN.format(start)}, ${WHEN_TIME.format(start)} — until reopened`
  const end = new Date(closure.endsAt)
  const wholeDays = WHEN_TIME.format(start) === '12:00 am' && WHEN_TIME.format(end) === '12:00 am'
  if (wholeDays) {
    const last = new Date(end.getTime() - 1)
    return WHEN.format(start) === WHEN.format(last) ? `${WHEN.format(start)}, all day` : `${WHEN.format(start)} – ${WHEN.format(last)}, all day`
  }
  return WHEN.format(start) === WHEN.format(end)
    ? `${WHEN.format(start)}, ${WHEN_TIME.format(start)} – ${WHEN_TIME.format(end)}`
    : `${WHEN.format(start)} ${WHEN_TIME.format(start)} – ${WHEN.format(end)} ${WHEN_TIME.format(end)}`
}

/** "Closed until Thu 20 Nov, 6:00 pm", "Closed until further notice". */
export function describeUntil(until: string | null): string {
  if (!until) return 'until further notice'
  const when = new Intl.DateTimeFormat('en-PK', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Karachi',
  }).format(new Date(until))
  return `until ${when}`
}
