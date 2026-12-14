// src/lib/db/policy-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { checkPolicy, type BookingPolicyValues } from '@/lib/booking-policy'

import { getAdminActor } from './admin-access'
import { logAdminAction } from './audit'
import { PLATFORM_POLICY_ID } from './booking-policy-store'
import { prisma } from './client'

/**
 * The Super Admin sets the platform's default booking policy. It applies to
 * new bookings at every listing that has not changed that value itself;
 * bookings already made keep the rules they were made under.
 */
export async function savePlatformPolicy(input: BookingPolicyValues): Promise<{ ok: boolean; message?: string }> {
  const actor = await getAdminActor()
  if (!actor) return { ok: false, message: 'Your Super Admin session has expired. Sign in again and retry.' }
  const checked = checkPolicy(input)
  if (!checked.ok) return checked
  const value = checked.value
  await prisma.bookingPolicy.upsert({
    where: { id: PLATFORM_POLICY_ID },
    create: { id: PLATFORM_POLICY_ID, ...value, updatedBy: actor.email ?? null },
    update: { ...value, updatedBy: actor.email ?? null },
  })
  await logAdminAction(
    actor,
    'policy.booking',
    'platform',
    PLATFORM_POLICY_ID,
    `free cancel ${value.freeCancelHours} h · late keeps ${value.lateCancelKeepPct}% · grace ${value.graceMinutes} min · no-show keeps ${value.noShowKeepPct}% · confirm within ${value.confirmWithinMinutes} min`,
  )
  revalidatePath('/admin/bookings')
  revalidatePath('/business/bookings')
  // Every station page shows these rules beside its booking panel.
  revalidatePath('/station/[slug]', 'page')
  return { ok: true }
}
