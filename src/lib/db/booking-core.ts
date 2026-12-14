// src/lib/db/booking-core.ts
import 'server-only'

import { toMinutes } from '@/lib/charger-host'

/**
 * Small pieces every booking path shares — host-actions (booking, moving,
 * the workflow), live status, fault reports — kept out of the 'use server'
 * files so none of them becomes a public endpoint. The slot rules themselves
 * (hours, closures, buffers, ports) live in host-actions.
 */

export type HeldInterval = { start: number; end: number }

/**
 * Where a booking is made: a partner listing (hosted by its owner) or an
 * operator station (hosted by the plugpk team). Sent from the browser as
 * "business:<id>" or "station:<id>"; a bare id is a partner listing.
 */
export type Venue = { kind: 'business' | 'station'; id: string }

export function parseVenue(raw: unknown): Venue | null {
  if (typeof raw !== 'string' || !raw || raw.length > 80) return null
  if (raw.startsWith('station:')) return { kind: 'station', id: raw.slice(8) }
  if (raw.startsWith('business:')) return { kind: 'business', id: raw.slice(9) }
  return { kind: 'business', id: raw }
}

/** The venue a booking row belongs to. */
export function venueOfBooking(row: { businessId: string | null; stationId: string | null }): Venue | null {
  if (row.businessId) return { kind: 'business', id: row.businessId }
  if (row.stationId) return { kind: 'station', id: row.stationId }
  return null
}

/** The booking rows of this venue, for a Prisma where clause. */
export const venueWhere = (venue: Venue) => (venue.kind === 'station' ? { stationId: venue.id } : { businessId: venue.id })

/** The advisory-lock key every booking on one charger on one day shares. */
export const lockKey = (venue: Venue, chargerId: string, date: string) => `booking|${venue.kind}|${venue.id}|${chargerId}|${date}`

export const toInterval = (row: { startTime: string; endTime: string }): HeldInterval => ({
  start: toMinutes(row.startTime),
  end: toMinutes(row.endTime),
})
