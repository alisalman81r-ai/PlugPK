// src/components/map/hours.ts
//
// One line about a station's hours for the station list: "Open 24/7",
// "Open · Closes 10 PM", "Closes soon · 10 PM", "Closed · Opens 9 AM".
// Worked out against the visitor's clock, so it is only ever called after
// mount (the server's "now" is not the visitor's).

import type { DayHours, OperatingHours } from '@/lib/types'

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

export type HoursTone = 'open' | 'soon' | 'closed'
export interface HoursLine {
  tone: HoursTone
  text: string
}

const minutes = (hhmm: string): number | null => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/** 22:00 → "10 PM", 09:30 → "9:30 AM", 23:59 → "midnight". */
const clock = (total: number): string => {
  if (total >= 23 * 60 + 59 || total === 0) return 'midnight'
  const h24 = Math.floor(total / 60)
  const m = total % 60
  const h = h24 % 12 === 0 ? 12 : h24 % 12
  return `${h}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h24 < 12 ? 'AM' : 'PM'}`
}

const usable = (day: DayHours | undefined): day is DayHours =>
  Boolean(day && !day.isClosed && minutes(day.open) !== null && minutes(day.close) !== null)

/**
 * Null when nothing is known: business listings arrive with every day marked
 * closed and no times, and "Closed" there would be a claim nobody made.
 */
export function hoursLine(hours: OperatingHours | undefined, now: Date): HoursLine | null {
  if (!hours) return null
  if (hours.is24Hours) return { tone: 'open', text: 'Open 24/7' }
  if (!DAYS.some((key) => usable(hours[key]))) return null

  const today = hours[DAYS[now.getDay()]!]
  const at = now.getHours() * 60 + now.getMinutes()

  if (usable(today)) {
    const open = minutes(today.open)!
    const close = minutes(today.close)!
    // A close at or before the open runs past midnight.
    const overnight = close <= open
    const isOpen = overnight ? at >= open || at < close : at >= open && at < close
    if (isOpen) {
      const left = (close - at + 24 * 60) % (24 * 60)
      return left <= 60
        ? { tone: 'soon', text: `Closes soon · ${clock(close)}` }
        : { tone: 'open', text: `Open · Closes ${clock(close)}` }
    }
    if (at < open) return { tone: 'closed', text: `Closed · Opens ${clock(open)}` }
  }

  // Closed for the rest of today: say when it next opens.
  for (let ahead = 1; ahead <= 7; ahead++) {
    const day = hours[DAYS[(now.getDay() + ahead) % 7]!]
    if (usable(day)) {
      const label = ahead === 1 ? '' : ` ${DAYS[(now.getDay() + ahead) % 7]!.slice(0, 3).replace(/^./, (c) => c.toUpperCase())}`
      return { tone: 'closed', text: `Closed · Opens${label} ${clock(minutes(day.open)!)}` }
    }
  }
  return { tone: 'closed', text: 'Closed' }
}
