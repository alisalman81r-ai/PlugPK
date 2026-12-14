// src/lib/db/sign-in-methods-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { enabledProviders, isProviderId, type ProviderId } from '@/lib/oauth/providers'

import { prisma } from './client'
import { unlinkProvider } from './oauth-signin'
import { getSessionUserId } from './session'
import { recordSiteEvent } from './site-events'

/*
  The ways into the signed-in account, for Settings: password, Google, Apple.
  Public endpoints ('use server'); identity always comes from the session,
  and nothing can remove an account's last way in.
*/

export interface SignInMethods {
  email: string
  hasPassword: boolean
  linked: { provider: ProviderId; email: string | null }[]
  /** Providers offered on this deployment. */
  available: ProviderId[]
}

export async function getMySignInMethods(): Promise<SignInMethods | null> {
  const userId = await getSessionUserId()
  if (!userId) return null
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      email: true,
      passwordHash: true,
      identities: { select: { provider: true, email: true }, orderBy: { createdAt: 'asc' } },
    },
  })
  if (!user) return null
  return {
    email: user.email,
    hasPassword: !!user.passwordHash,
    linked: user.identities
      .filter((row) => isProviderId(row.provider))
      .map((row) => ({ provider: row.provider as ProviderId, email: row.email })),
    available: enabledProviders(),
  }
}

export async function disconnectProvider(provider: string): Promise<{ ok: boolean; message?: string }> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in first.' }
  if (!isProviderId(provider)) return { ok: false, message: 'Unknown provider.' }

  const result = await unlinkProvider(userId, provider)
  if (result.ok) {
    await recordSiteEvent({
      userId,
      type: 'account.unlink',
      targetType: 'member',
      targetId: userId,
      summary: (who) => `${who} disconnected ${provider === 'google' ? 'Google' : 'Apple'}`,
    })
    revalidatePath('/dashboard/settings')
  }
  return result
}
