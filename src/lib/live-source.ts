// src/lib/live-source.ts
import type { LiveView } from './charger-status'
import { formatRelativeTime } from './utils'

/**
 * The line under a charger's status pill: where the status comes from.
 * A plain module so the station page's ChargerLive (a client component) and the
 * phone app's API word it the same way.
 */
export function liveSource(live: LiveView, now: number | null = Date.now()): string {
  if (live.source === 'booking' && live.status === 'occupied') return 'A booked driver is charging'
  if (live.source === 'booking') return live.portsBooked > 1 ? `${live.portsBooked} bookings running now` : 'Booked for now'
  if (live.source === 'host' && live.at) return now === null ? 'Host update' : `Host update · ${formatRelativeTime(live.at)}`
  return 'The host has not reported a status recently'
}
