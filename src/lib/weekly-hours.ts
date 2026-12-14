// src/lib/weekly-hours.ts
import { isClockTime, toMinutes } from './charger-host'
import type { DayHours, OperatingHours } from './types'

/**
 * A charger listing's week: which days it opens, and when. Stored in the same
 * OperatingHours shape the Station table uses, so the public listing renders
 * a partner's hours exactly as it renders a plugpk station's — and the booking
 * checks read the day's hours from the same value.
 *
 * A plain module, shared by the server checks, the Opening hours page and the
 * booking code. Days are Pakistan calendar days.
 */

export const WEEK_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
export type WeekDay = (typeof WEEK_DAYS)[number]

export const DAY_LABEL: Record<WeekDay, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
}

/** A sensible first week to edit from: every day 9 to 9. */
export const DEFAULT_WEEK: OperatingHours = {
  is24Hours: false,
  ...(Object.fromEntries(WEEK_DAYS.map((day) => [day, { open: '09:00', close: '21:00', isClosed: false }])) as Record<WeekDay, DayHours>),
}

/** The weekday of a Pakistan date key ("2026-11-20" → "friday"). */
export function weekdayOf(date: string): WeekDay {
  // A date key at noon UTC is the same calendar day in Pakistan.
  const index = new Date(`${date}T12:00:00Z`).getUTCDay() // 0 = Sunday
  return WEEK_DAYS[(index + 6) % 7]!
}

/**
 * A week from the browser or the database, checked: every day present, times
 * real, closing after opening. Returns the cleaned week or a reason.
 */
export function checkWeek(input: unknown): { ok: true; value: OperatingHours } | { ok: false; message: string } {
  if (!input || typeof input !== 'object') return { ok: false, message: 'Could not read the opening hours.' }
  const raw = input as Record<string, unknown>
  const is24Hours = raw.is24Hours === true
  const week = { is24Hours } as OperatingHours
  for (const day of WEEK_DAYS) {
    const entry = raw[day] as Partial<DayHours> | undefined
    const isClosed = entry?.isClosed === true
    if (is24Hours || isClosed) {
      week[day] = { open: isClosed ? '' : '00:00', close: isClosed ? '' : '24:00', isClosed }
      continue
    }
    if (!isClockTime(entry?.open) || !isClockTime(entry?.close)) {
      return { ok: false, message: `Enter opening and closing times for ${DAY_LABEL[day]}.` }
    }
    if (toMinutes(entry.close) - toMinutes(entry.open) < 30) {
      return { ok: false, message: `${DAY_LABEL[day]}: closing time must be at least 30 minutes after opening.` }
    }
    week[day] = { open: entry.open, close: entry.close, isClosed: false }
  }
  if (!is24Hours && WEEK_DAYS.every((day) => week[day].isClosed)) {
    return { ok: false, message: 'Open at least one day a week, or close the station from the Availability page.' }
  }
  return { ok: true, value: week }
}

/** The stored column: a week, or null where none has been set (or it is unreadable). */
export function parseWeek(value: string | null | undefined): OperatingHours | null {
  if (!value) return null
  try {
    const checked = checkWeek(JSON.parse(value))
    return checked.ok ? checked.value : null
  } catch {
    return null
  }
}

/**
 * When a listing is open on this Pakistan date, as booking hours — or null
 * when it is closed all day. "24:00" is a valid close here: booking code
 * reads times as minutes, so a 24-hour day is minutes 0 to 1440.
 */
export function hoursOn(week: OperatingHours, date: string): { openTime: string; closeTime: string } | null {
  if (week.is24Hours) return { openTime: '00:00', closeTime: '24:00' }
  const day = week[weekdayOf(date)]
  if (day.isClosed) return null
  return { openTime: day.open, closeTime: day.close }
}

/** "9:00 – 21:00", "Closed", "Open 24 hours" — one line per day for summaries. */
export function describeDay(week: OperatingHours, day: WeekDay): string {
  if (week.is24Hours) return 'Open 24 hours'
  const entry = week[day]
  return entry.isClosed ? 'Closed' : `${entry.open} – ${entry.close}`
}
