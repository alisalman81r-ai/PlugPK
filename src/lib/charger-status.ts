// src/lib/charger-status.ts

/**
 * Live charger status: what a charger is doing right now, as reported by the
 * people running it, plus what the booking calendar says.
 *
 * ── Why "reported", not "live" ──────────────────────────────────────
 *
 * plugpk has no connection to any charger's hardware. A status here is either
 *   - what the host (or, for the team's own stations, an operator) last said,
 *     always shown with when they said it, or
 *   - a confirmed booking that is running right now, which makes the charger
 *     Reserved without anyone having to tap anything.
 * Nothing is ever shown as a reading it is not.
 *
 * ── Freshness ───────────────────────────────────────────────────────
 *
 * Available, Occupied and Reserved describe a moment, so a report of one of
 * them counts only for a while (REPORT_FRESH_HOURS); after that the charger
 * reads "Not reported" again rather than claiming a state from yesterday.
 * Offline and Out of service describe a condition that lasts until somebody
 * fixes it, so they stand until the host changes them.
 *
 * Plain synchronous code: shared by the server, the map, the station page,
 * the booking panel and both portals, so every screen agrees.
 */

export type LiveStatus = 'available' | 'occupied' | 'reserved' | 'offline' | 'out-of-service'

/** What a screen shows: a status, or "not reported". */
export type ShownStatus = LiveStatus | 'unknown'

export const LIVE_STATUSES: LiveStatus[] = ['available', 'occupied', 'reserved', 'offline', 'out-of-service']

export const STATUS_LABEL: Record<ShownStatus, string> = {
  available: 'Available',
  occupied: 'Occupied',
  reserved: 'Reserved',
  offline: 'Offline',
  'out-of-service': 'Out of service',
  unknown: 'Not reported',
}

/** For hosts choosing a status: what each one tells drivers. */
export const STATUS_HINT: Record<LiveStatus, string> = {
  available: 'Working and free to use now',
  occupied: 'A car is charging on it now',
  reserved: 'Held for a driver who is on the way',
  offline: 'Switched off for now (power cut, site closed)',
  'out-of-service': 'Broken or under repair',
}

/** How long a moment-in-time report counts, in hours. */
export const REPORT_FRESH_HOURS: Record<LiveStatus, number | null> = {
  available: 12,
  occupied: 4,
  reserved: 4,
  offline: null,
  'out-of-service': null,
}

/** A charger that cannot be used or booked. */
export function isDown(status: ShownStatus | null | undefined): boolean {
  return status === 'offline' || status === 'out-of-service'
}

export function isLiveStatus(value: unknown): value is LiveStatus {
  return typeof value === 'string' && (LIVE_STATUSES as string[]).includes(value)
}

/**
 * The three conditions hosts could set before live status existed, read as
 * the nearest live status so nothing a host already said is lost. They are
 * never rewritten in the database; this mapping is applied on read.
 */
export function fromLegacyCondition(condition: unknown): LiveStatus | null {
  if (condition === 'working') return 'available'
  if (condition === 'maintenance' || condition === 'not-working') return 'out-of-service'
  return null
}

export interface LiveView {
  status: ShownStatus
  /**
   * Where the status comes from: the host's report, a booking running now, or
   * the station being closed (shut from the portal, a holiday, maintenance).
   */
  source: 'host' | 'booking' | 'closure' | null
  /** When the host reported it (ISO), when source is "host". */
  at: string | null
  /** Ports held right now by confirmed bookings. */
  portsBooked: number
  /** Driver fault reports still open on this charger. */
  openFaults: number
  /** When the newest open fault report was made (ISO). */
  faultAt: string | null
  /** "2 of 3 free": the host's recent free-port count, when the charger is Available. */
  portsFree: number | null
}

export const NOT_REPORTED: LiveView = { status: 'unknown', source: null, at: null, portsBooked: 0, openFaults: 0, faultAt: null, portsFree: null }

/**
 * The status to show for one charger now.
 *
 *   1. Offline / Out of service from the host stand until changed.
 *   2. Occupied, while booked drivers are checked in or charging on every port,
 *      or if the host reported it within its window.
 *   3. Reserved, when confirmed bookings running now hold every port.
 *   4. Reserved or Available, if reported within their windows.
 *   5. Otherwise not reported.
 */
export function resolveLiveStatus(input: {
  reported: LiveStatus | null
  reportedAt: string | Date | null
  ports: number
  portsBooked: number
  /** Ports in use now by booked drivers who are checked in or charging. */
  portsInUse?: number
  /**
   * The host's "ports free" count and when they gave it, already checked for
   * freshness (see isFreshReport). The newer of this and the status report wins.
   */
  freePorts?: { count: number; at: string } | null
  /** The station is closed now: every charger shows Offline. */
  closed?: boolean
  openFaults?: number
  faultAt?: string | null
  now?: Date
}): LiveView {
  const now = (input.now ?? new Date()).getTime()
  const at = input.reportedAt ? new Date(input.reportedAt) : null
  const atIso = at && !Number.isNaN(at.getTime()) ? at.toISOString() : null
  const fresh = (status: LiveStatus) => {
    const hours = REPORT_FRESH_HOURS[status]
    if (hours === null) return true
    return atIso !== null && now - new Date(atIso).getTime() <= hours * 3_600_000
  }
  const base = {
    portsBooked: Math.max(0, input.portsBooked),
    openFaults: Math.max(0, input.openFaults ?? 0),
    faultAt: input.faultAt ?? null,
    portsFree: null as number | null,
  }
  const reported = input.reported
  const host = (status: LiveStatus): LiveView => ({ status, source: 'host', at: atIso, ...base })

  const ports = Math.max(1, input.ports)
  const inUse = Math.max(0, input.portsInUse ?? 0)
  if (input.closed) return { status: 'offline', source: 'closure', at: null, ...base }
  if (reported && isDown(reported)) return host(reported)
  if (inUse >= ports) return { status: 'occupied', source: 'booking', at: null, ...base }

  // A free-port count newer than the status report speaks for itself: none
  // free is Occupied; some free is Available ("2 of 3 free"), unless bookings
  // running now hold every one of them.
  const free = input.freePorts
  if (free && (!atIso || new Date(free.at).getTime() >= new Date(atIso).getTime())) {
    const count = Math.max(0, Math.min(ports, free.count))
    const counted = { ...base, at: free.at, source: 'host' as const }
    if (count === 0) return { ...counted, status: 'occupied' }
    if (input.portsBooked > 0 && input.portsBooked >= count) return { status: 'reserved', source: 'booking', at: null, ...base }
    return { ...counted, status: 'available', portsFree: count }
  }

  if (reported === 'occupied' && fresh('occupied')) return host('occupied')
  if (input.portsBooked + inUse >= ports && input.portsBooked > 0) {
    return { status: 'reserved', source: 'booking', at: null, ...base }
  }
  if (reported === 'reserved' && fresh('reserved')) return host('reserved')
  if (reported === 'available' && fresh('available')) return host('available')
  return { ...NOT_REPORTED, ...base }
}

/**
 * One status for a whole station, from its chargers' statuses now: what a
 * driver looking at the map most needs to know.
 *
 *   - Any charger Available → Available (there is somewhere to plug in).
 *   - Otherwise Occupied, then Reserved.
 *   - Otherwise, if any charger is down: Out of service beats Offline.
 *   - No charger with a current status → Not reported.
 */
export function stationStatus(statuses: (ShownStatus | null | undefined)[]): ShownStatus {
  const order: ShownStatus[] = ['available', 'occupied', 'reserved', 'out-of-service', 'offline']
  return order.find((status) => statuses.includes(status)) ?? 'unknown'
}

/**
 * Solid fills for a map pin in each status, with white text on top.
 * The 600 shades, not 500: white on emerald-500 is too faint to read.
 * Not reported has none; the pin keeps its usual look.
 */
export const STATUS_PIN: Record<LiveStatus, { body: string; tail: string; swatch: string }> = {
  available: { body: 'bg-emerald-600 border-emerald-700', tail: 'bg-emerald-600 border-emerald-700', swatch: 'bg-emerald-600' },
  occupied: { body: 'bg-blue-600 border-blue-700', tail: 'bg-blue-600 border-blue-700', swatch: 'bg-blue-600' },
  reserved: { body: 'bg-violet-600 border-violet-700', tail: 'bg-violet-600 border-violet-700', swatch: 'bg-violet-600' },
  offline: { body: 'bg-slate-500 border-slate-600', tail: 'bg-slate-500 border-slate-600', swatch: 'bg-slate-500' },
  'out-of-service': { body: 'bg-red-600 border-red-700', tail: 'bg-red-600 border-red-700', swatch: 'bg-red-600' },
}

/** Tailwind classes for a status pill and its dot, on light backgrounds. */
export const STATUS_TONE: Record<ShownStatus, { pill: string; dot: string }> = {
  available: { pill: 'border-emerald-200 bg-emerald-50 text-emerald-800', dot: 'bg-emerald-500' },
  // `blue`, not `sky`: this project maps sky to the brand accent (tailwind.config.ts).
  occupied: { pill: 'border-blue-200 bg-blue-50 text-blue-800', dot: 'bg-blue-500' },
  reserved: { pill: 'border-violet-200 bg-violet-50 text-violet-800', dot: 'bg-violet-500' },
  offline: { pill: 'border-slate-300 bg-slate-100 text-slate-700', dot: 'bg-slate-500' },
  'out-of-service': { pill: 'border-red-200 bg-red-50 text-red-800', dot: 'bg-red-500' },
  unknown: { pill: 'border-ink/10 bg-white text-muted', dot: 'bg-fog' },
}

// ─── Fault reports ─────────────────────────────────────────

export type FaultCategory = 'not-charging' | 'stops-early' | 'connector-damaged' | 'screen-payment' | 'bay-blocked' | 'other'

export const FAULT_CATEGORIES: FaultCategory[] = ['not-charging', 'stops-early', 'connector-damaged', 'screen-payment', 'bay-blocked', 'other']

export const FAULT_LABEL: Record<FaultCategory, string> = {
  'not-charging': 'Does not start charging',
  'stops-early': 'Stops or slows down mid-charge',
  'connector-damaged': 'Cable or connector damaged',
  'screen-payment': 'Screen, app or payment not working',
  'bay-blocked': 'Bay blocked by a non-charging car',
  other: 'Something else',
}

export type FaultStatus = 'open' | 'acknowledged' | 'resolved' | 'dismissed'

export const FAULT_STATUS_LABEL: Record<FaultStatus, string> = {
  open: 'New',
  acknowledged: 'Being looked at',
  resolved: 'Fixed',
  dismissed: 'Closed',
}

/** Reports still waiting on the host. */
export const OPEN_FAULT_STATUSES: FaultStatus[] = ['open', 'acknowledged']

/** A report older than this stops showing on the public charger card. */
export const FAULT_PUBLIC_DAYS = 3
