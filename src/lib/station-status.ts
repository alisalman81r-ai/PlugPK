// src/lib/station-status.ts

import type { StationStatus } from '@/lib/types'

/**
 * Station states that change what a driver can do with a listing.
 *
 * 'coming-soon' is a charger an operator or directory has announced but that
 * is not open yet (under installation, or with an opening date). It is shown
 * on the map so drivers know it is on the way, always labelled, and is never
 * offered as a charging stop. 'offline' is a charger reported out of service.
 * Neither can be planned around.
 *
 * Client-safe: imported by map and route components.
 */
export const COMING_SOON_LABEL = 'Coming soon'

export function isComingSoon(station: { status?: StationStatus | string }): boolean {
  return station.status === 'coming-soon'
}

/** Whether the route planner may stop here to charge. */
export function isChargeable(station: { status?: StationStatus | string }): boolean {
  return station.status !== 'coming-soon' && station.status !== 'offline'
}
