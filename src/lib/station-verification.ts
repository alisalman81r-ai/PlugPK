// src/lib/station-verification.ts
import type { Station } from '@/lib/types'

/*
  ── The "Verified by plugpk" badge ───────────────────────────────────────

  A station shows the badge only when somebody on the plugpk team has checked
  it and switched Verified on in the admin. Nothing turns it on by itself:
  approving a partner listing makes it live on the map, which is a different
  thing from the team having checked it.

  A check goes stale, so it lasts VERIFICATION_VALID_MONTHS. After that the
  badge disappears from the public site and the admin shows "re-check due"
  until somebody checks the station again and ticks "Checked again today".
  Editing a station's other details never renews it: a phone-number fix is not
  a visit.

  While a station is verified the badge still steps aside when the site says
  something is wrong right now: offline, not open yet, closed by its host, or
  with a driver's fault report still open. A badge next to a broken charger
  would say the opposite of what the driver is about to find.

  Every surface (pin, card, list, station page, route stops) asks
  showsVerifiedBadge, so they can never disagree.
*/

export const VERIFICATION_VALID_MONTHS = 6

export interface VerificationState {
  isVerified: boolean
  /** ISO time the team last checked it; absent when never checked. */
  verifiedAt?: string | null
}

/** When a check made at `verifiedAt` stops counting. */
export function verificationExpiresAt(verifiedAt: string | Date): Date {
  const expires = new Date(verifiedAt)
  expires.setUTCMonth(expires.getUTCMonth() + VERIFICATION_VALID_MONTHS)
  return expires
}

/** Switched on, with a check date, and that check is less than six months old. */
export function isVerificationCurrent(state: VerificationState, now: Date = new Date()): boolean {
  if (!state.isVerified || !state.verifiedAt) return false
  const at = new Date(state.verifiedAt)
  if (Number.isNaN(at.getTime())) return false
  return now.getTime() < verificationExpiresAt(at).getTime()
}

/** Switched on, but the six months have run out: the admin should check it again. */
export function isVerificationDue(state: VerificationState, now: Date = new Date()): boolean {
  return state.isVerified && !isVerificationCurrent(state, now)
}

type BadgeInput = Pick<Station, 'isVerified' | 'verifiedAt' | 'status' | 'temporaryClosure' | 'connectors'>

/** Whether the public site shows the Verified badge on this station right now. */
export function showsVerifiedBadge(station: BadgeInput, now: Date = new Date()): boolean {
  if (!isVerificationCurrent(station, now)) return false
  if (station.status === 'offline' || station.status === 'coming-soon') return false
  if (station.temporaryClosure) return false
  if (station.connectors.some((connector) => (connector.live?.openFaults ?? 0) > 0)) return false
  return true
}

/**
 * Whether the public site shows the Verified service badge on an EV service
 * (installer, supplier, roadside help). The same switch and six months as a
 * station; a service has no live state to step aside for.
 */
export function showsServiceVerifiedBadge(service: VerificationState, now: Date = new Date()): boolean {
  return isVerificationCurrent(service, now)
}

/** "12 Nov 2026", in Pakistan time, for the badge's tooltip and the admin. */
export function formatVerifiedDate(iso: string | Date): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' })
}

/**
 * What to store when an admin saves the Verified control.
 *
 * - Switched off: everything is cleared.
 * - Switched on for the first time (or after being off): checked now, by them.
 * - Already on: kept as it was, unless they ticked "Checked again today",
 *   which restarts the six months. Saving other edits never renews it — not
 *   even for a row ticked before check dates existed, which has no date and
 *   so reads "re-check due" until somebody actually checks it.
 */
export function nextVerification(
  previous: { isVerified: boolean; verifiedAt: Date | null; verifiedBy: string | null } | null,
  input: { on: boolean; renew: boolean },
  checkedBy: string,
  now: Date = new Date(),
): { isVerified: boolean; verifiedAt: Date | null; verifiedBy: string | null } {
  if (!input.on) return { isVerified: false, verifiedAt: null, verifiedBy: null }
  if (previous?.isVerified && !input.renew) {
    return { isVerified: true, verifiedAt: previous.verifiedAt, verifiedBy: previous.verifiedBy }
  }
  return { isVerified: true, verifiedAt: now, verifiedBy: checkedBy }
}
