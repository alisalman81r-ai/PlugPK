// src/lib/db/oauth-signin.ts
import 'server-only'

import { randomUUID } from 'node:crypto'

import { Prisma } from '@prisma/client'

import type { ProviderIdentity } from '@/lib/oauth/providers'

import { prisma } from './client'
import { recordSiteEvent } from './site-events'

/**
 * Turns a verified Google or Apple identity into a plugpk account.
 *
 * Not a 'use server' module: only the callback route, after it has checked
 * the state cookie and the ID token, may call this.
 *
 * The account is found, in order, by
 *   1. the provider's own id for the person (AuthIdentity) — the only thing
 *      that is stable; an email can change at the provider;
 *   2. an existing account with the same email, but only when the provider
 *      says it verified that address — linking on an address nobody proved
 *      would hand the account to whoever typed it;
 *   3. otherwise a new account, with that verified email.
 *
 * Case 2 never applies to an operator (isAdmin) account: it must sign in
 * with its password and connect the provider from Settings.
 *
 * Case 2 has one trap. Someone can sign up with a password under another
 * person's address and never verify it, then wait for the real owner to
 * arrive with Google ("pre-hijacking"). So when the matched account was
 * never verified, its password is cleared and its sessions ended before the
 * provider is linked: the account becomes the address owner's alone. The
 * owner can choose a password again from Settings.
 */

export type ProviderSignInResult =
  | { ok: true; userId: string; created: boolean; linked: boolean }
  | { ok: false; reason: 'in-use' | 'no-email' | 'no-account' | 'link-required' }

export async function completeProviderSignIn(
  identity: ProviderIdentity,
  { linkUserId, source }: { linkUserId: string | null; source: 'web' | 'app' },
): Promise<ProviderSignInResult> {
  const existing = await prisma.authIdentity.findUnique({
    where: { provider_subject: { provider: identity.provider, subject: identity.subject } },
    select: { userId: true },
  })

  // ── Linking from Settings ──
  if (linkUserId) {
    if (existing) {
      return existing.userId === linkUserId
        ? { ok: true, userId: linkUserId, created: false, linked: false }
        : { ok: false, reason: 'in-use' }
    }
    const account = await prisma.user.findUnique({ where: { id: linkUserId }, select: { id: true } })
    if (!account) return { ok: false, reason: 'no-account' }
    const linked = await addIdentity(linkUserId, identity)
    if (!linked) return { ok: false, reason: 'in-use' }
    await record(linkUserId, identity, 'link')
    return { ok: true, userId: linkUserId, created: false, linked: true }
  }

  // ── 1. Signed in with this provider before ──
  if (existing) return { ok: true, userId: existing.userId, created: false, linked: false }

  // ── 2. An account already holds this verified email ──
  if (identity.email && identity.emailVerified) {
    const byEmail = await prisma.user.findUnique({
      where: { email: identity.email },
      select: { id: true, emailVerifiedAt: true, isAdmin: true },
    })
    // An operator account is never joined to a provider by its email alone:
    // that would make the provider account a second key to /admin without
    // the operator ever choosing it. It can still be connected deliberately,
    // signed in, from Settings (the linkUserId path above).
    if (byEmail?.isAdmin) return { ok: false, reason: 'link-required' }
    if (byEmail) {
      if (!byEmail.emailVerifiedAt) {
        await prisma.user.update({
          where: { id: byEmail.id },
          data: { emailVerifiedAt: new Date(), passwordHash: null, mustChangePassword: false, sessionVersion: { increment: 1 } },
        })
      }
      const linked = await addIdentity(byEmail.id, identity)
      if (!linked) return { ok: false, reason: 'in-use' }
      await record(byEmail.id, identity, 'link')
      return { ok: true, userId: byEmail.id, created: false, linked: true }
    }
  }

  // ── 3. A new account ──
  // Every account has a verified email, and a provider account without one
  // cannot give it.
  if (!identity.email || !identity.emailVerified) return { ok: false, reason: 'no-email' }

  const userId = randomUUID()
  const name = identity.name || identity.email.split('@')[0]?.slice(0, 80) || 'plugpk member'
  try {
    await prisma.user.create({
      data: {
        id: userId,
        email: identity.email,
        name,
        passwordHash: null,
        emailVerifiedAt: new Date(),
        signupSource: source,
        identities: {
          create: { id: randomUUID(), provider: identity.provider, subject: identity.subject, email: identity.email },
        },
      },
    })
  } catch (error) {
    // Two callbacks for one person at once: the other one made the account.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const again = await prisma.authIdentity.findUnique({
        where: { provider_subject: { provider: identity.provider, subject: identity.subject } },
        select: { userId: true },
      })
      if (again) return { ok: true, userId: again.userId, created: false, linked: false }
      return { ok: false, reason: 'in-use' }
    }
    throw error
  }

  await recordSiteEvent({
    userId,
    type: 'account.signup',
    targetType: 'member',
    targetId: userId,
    summary: (who) => `${who} created an account with ${identity.provider === 'google' ? 'Google' : 'Apple'}`,
  })
  return { ok: true, userId, created: true, linked: false }
}

/** False when this provider account is already linked elsewhere (a race lost). */
async function addIdentity(userId: string, identity: ProviderIdentity): Promise<boolean> {
  try {
    await prisma.authIdentity.create({
      data: { id: randomUUID(), userId, provider: identity.provider, subject: identity.subject, email: identity.email },
    })
    return true
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const owner = await prisma.authIdentity.findUnique({
        where: { provider_subject: { provider: identity.provider, subject: identity.subject } },
        select: { userId: true },
      })
      return owner?.userId === userId
    }
    throw error
  }
}

async function record(userId: string, identity: ProviderIdentity, kind: 'link') {
  const label = identity.provider === 'google' ? 'Google' : 'Apple'
  await recordSiteEvent({
    userId,
    type: `account.${kind}`,
    targetType: 'member',
    targetId: userId,
    summary: (who) => `${who} connected ${label}`,
  })
}

/** Removes a linked provider, unless it is the account's only way in. */
export async function unlinkProvider(userId: string, provider: string): Promise<{ ok: boolean; message?: string }> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true, identities: { select: { id: true, provider: true } } },
  })
  if (!user) return { ok: false, message: 'That account no longer exists.' }
  const target = user.identities.find((row) => row.provider === provider)
  if (!target) return { ok: true }

  const otherWays = (user.passwordHash ? 1 : 0) + user.identities.filter((row) => row.id !== target.id).length
  if (otherWays === 0) {
    return { ok: false, message: 'This is the only way into your account. Set a password first.' }
  }
  await prisma.authIdentity.delete({ where: { id: target.id } })
  return { ok: true }
}
