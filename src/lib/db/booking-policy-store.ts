// src/lib/db/booking-policy-store.ts
import 'server-only'

import { DEFAULT_POLICY, mergePolicy, POLICY_KEYS, type BookingPolicyValues, type PolicyKey } from '@/lib/booking-policy'

import { prisma } from './client'

/**
 * Where the booking policy comes from: the platform default the Super Admin
 * sets (BookingPolicy row "platform"), with each listing's own overrides on
 * top (HostSettings for a partner, StationBookingSettings for a station).
 */

export const PLATFORM_POLICY_ID = 'platform'

export async function getPlatformPolicy(): Promise<BookingPolicyValues> {
  try {
    const row = await prisma.bookingPolicy.findUnique({ where: { id: PLATFORM_POLICY_ID } })
    return row ? mergePolicy(DEFAULT_POLICY, row) : DEFAULT_POLICY
  } catch (error) {
    console.error('[policy] could not read the platform policy; using the default', error)
    return DEFAULT_POLICY
  }
}

export type PolicyOverrides = Partial<Record<PolicyKey, number | null>>

/** The override columns of a settings row, as a plain object. */
export function overridesOf(row: Partial<Record<PolicyKey, number | null>> | null | undefined): PolicyOverrides {
  const out: PolicyOverrides = {}
  for (const key of POLICY_KEYS) out[key] = row?.[key] ?? null
  return out
}

/** The policy a new booking at this venue is made under. */
export async function getVenuePolicy(venue: { kind: 'business' | 'station'; id: string }): Promise<BookingPolicyValues> {
  const platform = await getPlatformPolicy()
  const row =
    venue.kind === 'station'
      ? await prisma.stationBookingSettings.findUnique({ where: { stationId: venue.id } })
      : await prisma.hostSettings.findUnique({ where: { businessId: venue.id } })
  return mergePolicy(platform, overridesOf(row))
}
