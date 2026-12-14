// src/lib/db/live-status.ts
import 'server-only'

import { AT_CHARGER_STATUSES, karachiNow, toMinutes } from '@/lib/charger-host'
import {
  FAULT_PUBLIC_DAYS,
  isDown,
  isLiveStatus,
  OPEN_FAULT_STATUSES,
  resolveLiveStatus,
  type LiveStatus,
  type LiveView,
} from '@/lib/charger-status'
import type { Station } from '@/lib/types'

import { chargerReport, type ListingCharger } from './business-listing'
import { isFreshReport } from './business-to-station'
import { getActiveClosures } from './closure-queries'
import { sweepBookings } from './booking-sweep'
import { prisma } from './client'

/**
 * Puts the current status on every charger of the given stations: the host's
 * report while it is current, Reserved while confirmed bookings running now
 * hold every port, and any open driver fault reports.
 *
 * Two small queries cover any number of stations — one for bookings running
 * at this minute, one for open fault reports — so the map pays the same for
 * one pin as for a hundred. A failed lookup leaves statuses as reported rather
 * than taking the page down.
 */

/** How a booking or report names its venue, the same rule the station page uses. */
export function venueKeyOf(station: Pick<Station, 'id' | 'businessId'>): string {
  return station.businessId ? `business:${station.businessId}` : `station:${station.id}`
}

const chargerKey = (venue: string, chargerId: string) => `${venue}|${chargerId}`

interface Signals {
  booked: Map<string, number>
  inUse: Map<string, number>
  faults: Map<string, { count: number; latest: Date }>
}

async function loadSignals(venues: { businessIds: string[]; stationIds: string[] }, now: Date): Promise<Signals> {
  const signals: Signals = { booked: new Map(), inUse: new Map(), faults: new Map() }
  if (venues.businessIds.length === 0 && venues.stationIds.length === 0) return signals

  const { date, minutes } = karachiNow(now)
  const venueOr = [
    ...(venues.businessIds.length ? [{ businessId: { in: venues.businessIds } }] : []),
    ...(venues.stationIds.length ? [{ stationId: { in: venues.stationIds } }] : []),
  ]
  const since = new Date(now.getTime() - FAULT_PUBLIC_DAYS * 86_400_000)

  try {
    // Lapsed requests and no-shows must not show as Reserved.
    await sweepBookings(now)
    const [bookings, faults] = await Promise.all([
      prisma.chargerBooking.findMany({
        where: { date, status: { in: ['confirmed', ...AT_CHARGER_STATUSES] }, OR: venueOr },
        select: { businessId: true, stationId: true, chargerId: true, startTime: true, endTime: true, status: true },
      }),
      prisma.chargerFaultReport.findMany({
        where: { status: { in: OPEN_FAULT_STATUSES }, createdAt: { gte: since }, OR: venueOr },
        select: { businessId: true, stationId: true, chargerId: true, createdAt: true },
      }),
    ])
    for (const booking of bookings) {
      const venue = booking.businessId ? `business:${booking.businessId}` : `station:${booking.stationId}`
      const key = chargerKey(venue, booking.chargerId)
      // A driver checked in or charging is at the charger now, whatever the clock says.
      if (booking.status !== 'confirmed') {
        signals.inUse.set(key, (signals.inUse.get(key) ?? 0) + 1)
        continue
      }
      if (toMinutes(booking.startTime) > minutes || toMinutes(booking.endTime) <= minutes) continue
      signals.booked.set(key, (signals.booked.get(key) ?? 0) + 1)
    }
    for (const fault of faults) {
      const venue = fault.businessId ? `business:${fault.businessId}` : `station:${fault.stationId}`
      const key = chargerKey(venue, fault.chargerId)
      const current = signals.faults.get(key)
      signals.faults.set(key, {
        count: (current?.count ?? 0) + 1,
        latest: current && current.latest > fault.createdAt ? current.latest : fault.createdAt,
      })
    }
  } catch (error) {
    console.error('[live-status] could not read bookings or fault reports', error)
  }
  return signals
}

function withSignals(station: Station, signals: Signals, now: Date): Station {
  const venue = venueKeyOf(station)
  const connectors = station.connectors.map((connector) => {
    const key = chargerKey(venue, connector.id)
    const fault = signals.faults.get(key)
    const live = resolveLiveStatus({
      reported: connector.report?.status ?? null,
      reportedAt: connector.report?.at ?? null,
      ports: connector.ports,
      portsBooked: signals.booked.get(key) ?? 0,
      portsInUse: signals.inUse.get(key) ?? 0,
      freePorts:
        typeof connector.hostFreePorts === 'number' && connector.hostFreePortsAt
          ? { count: connector.hostFreePorts, at: connector.hostFreePortsAt }
          : null,
      closed: Boolean(station.temporaryClosure),
      openFaults: fault?.count ?? 0,
      faultAt: fault?.latest.toISOString() ?? null,
      now,
    })
    return isDown(live.status)
      ? { ...connector, live, status: 'offline' as const, availablePorts: 0 }
      : { ...connector, live }
  })

  // An operator station every one of whose chargers has been reported down is
  // offline. A partner listing's status is already worked out from its reports.
  const allDown = connectors.length > 0 && connectors.every((connector) => isDown(connector.live.status))
  const status = !station.businessId && allDown && station.status !== 'coming-soon' ? 'offline' : station.status
  return { ...station, connectors, status }
}

export async function applyLiveStatus(stations: Station[], now = new Date()): Promise<Station[]> {
  const businessIds = stations.flatMap((station) => (station.businessId ? [station.businessId] : []))
  const stationIds = stations.flatMap((station) => (station.businessId ? [] : [station.id]))
  const signals = await loadSignals({ businessIds, stationIds }, now)
  return stations.map((station) => withSignals(station, signals, now))
}

export async function applyLiveStatusOne(station: Station, now = new Date()): Promise<Station> {
  const [one] = await applyLiveStatus([station], now)
  return one ?? station
}

/**
 * For the host's own screens: each charger's last report and what drivers see
 * now, keyed by the id the status buttons use (a charger saved before ids
 * existed answers to its positional id, as everywhere else).
 */
export async function hostChargerLive(
  target: { kind: 'business'; businessId: string; chargers: ListingCharger[] } | { kind: 'station'; stationId: string; connectors: { id: string; ports: number; liveStatus: string | null; liveStatusAt: Date | null }[] },
  now = new Date(),
): Promise<{ id: string; ports: number; reported: LiveStatus | null; reportedAt: string | null; free: { count: number; at: string } | null; live: LiveView }[]> {
  const rows =
    target.kind === 'business'
      ? target.chargers.map((charger, index) => {
          const report = chargerReport(charger)
          const ports = Math.max(1, charger.ports || 1)
          const free =
            typeof charger.freePorts === 'number' && charger.freePortsAt && isFreshReport(charger.freePortsAt)
              ? { count: Math.min(Math.max(0, charger.freePorts), ports), at: charger.freePortsAt }
              : null
          return { id: charger.id ?? `c-legacy-${index}`, ports, reported: report?.status ?? null, reportedAt: report?.at ?? null, free }
        })
      : target.connectors.map((connector) => ({
          id: connector.id,
          ports: Math.max(1, connector.ports || 1),
          reported: isLiveStatus(connector.liveStatus) ? connector.liveStatus : null,
          reportedAt: connector.liveStatusAt?.toISOString() ?? null,
          free: null,
        }))
  const closed = target.kind === 'business' ? (await getActiveClosures([target.businessId])).has(target.businessId) : false
  const venue = target.kind === 'business' ? `business:${target.businessId}` : `station:${target.stationId}`
  const signals = await loadSignals(
    target.kind === 'business' ? { businessIds: [target.businessId], stationIds: [] } : { businessIds: [], stationIds: [target.stationId] },
    now,
  )
  return rows.map((row) => {
    const key = chargerKey(venue, row.id)
    const fault = signals.faults.get(key)
    return {
      ...row,
      live: resolveLiveStatus({
        reported: row.reported,
        reportedAt: row.reportedAt,
        ports: row.ports,
        portsBooked: signals.booked.get(key) ?? 0,
        portsInUse: signals.inUse.get(key) ?? 0,
        freePorts: row.free,
        closed,
        openFaults: fault?.count ?? 0,
        faultAt: fault?.latest.toISOString() ?? null,
        now,
      }),
    }
  })
}
