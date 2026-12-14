// src/app/api/auth/[provider]/callback/route.ts
//
// Where Google (GET, query string) and Apple (POST, form_post) send the
// browser back. Checks the state against this browser's signed cookie, trades
// the code for a verified ID token, then signs in, signs up or links
// (src/lib/db/oauth-signin.ts).

import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { prisma } from '@/lib/db/client'
import { completeProviderSignIn } from '@/lib/db/oauth-signin'
import { startSession } from '@/lib/db/session'
import { recordSiteEvent } from '@/lib/db/site-events'
import { callbackUrl, exchangeCode, isProviderId, siteOrigin, type ProviderId } from '@/lib/oauth/providers'
import { isAppPath, withParam } from '@/lib/oauth/redirects'
import { OAUTH_COOKIE, openState, sameState, type OAuthState } from '@/lib/oauth/state'
import { getUserAuthConfigError } from '@/lib/user-auth'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, context: { params: { provider: string } }) {
  return handle(request, context.params.provider, new URL(request.url).searchParams)
}

export async function POST(request: Request, context: { params: { provider: string } }) {
  let fields: URLSearchParams
  try {
    const form = await request.formData()
    fields = new URLSearchParams()
    for (const [key, value] of form.entries()) if (typeof value === 'string') fields.set(key, value)
  } catch {
    fields = new URLSearchParams()
  }
  return handle(request, context.params.provider, fields)
}

/** The name Apple posts with the code on a person's first sign-in only. */
function appleName(raw: string | null): string | null {
  if (!raw || raw.length > 2000) return null
  try {
    const parsed = JSON.parse(raw) as { name?: { firstName?: unknown; lastName?: unknown } }
    const parts = [parsed.name?.firstName, parsed.name?.lastName].filter((part): part is string => typeof part === 'string' && !!part.trim())
    return parts.join(' ').trim().slice(0, 80) || null
  } catch {
    return null
  }
}

async function handle(request: Request, providerParam: string, fields: URLSearchParams) {
  const origin = siteOrigin(request.url)
  const saved = openState(cookies().get(OAUTH_COOKIE)?.value)
  // One use: the cookie goes whatever happens next.
  cookies().delete({ name: OAUTH_COOKIE, path: '/api/auth' })

  const go = (path: string) => NextResponse.redirect(new URL(path, origin), 303)
  const fail = (code: string, state: OAuthState | null, provider: string) => {
    const redirect = state?.redirect ?? '/dashboard'
    const back = state?.linkUserId || isAppPath(redirect) ? redirect : withParam('/login', 'redirect', redirect)
    return go(withParam(withParam(back, 'auth_error', code), 'auth_provider', isProviderId(provider) ? provider : ''))
  }

  if (!isProviderId(providerParam)) return fail('unavailable', saved, providerParam)
  const provider: ProviderId = providerParam

  if (!saved || saved.provider !== provider) return fail('expired', null, provider)
  if (!sameState(fields.get('state') ?? '', saved.state)) return fail('expired', saved, provider)

  const providerError = fields.get('error')
  if (providerError) {
    // access_denied (Google) and user_cancelled_authorize (Apple) are a person changing their mind.
    return fail(/denied|cancel/i.test(providerError) ? 'cancelled' : 'failed', saved, provider)
  }

  const exchanged = await exchangeCode(provider, {
    code: fields.get('code') ?? '',
    verifier: saved.verifier,
    nonce: saved.nonce,
    redirectUri: callbackUrl(provider, origin),
    nameHint: provider === 'apple' ? appleName(fields.get('user')) : null,
  })
  if (!exchanged.ok) return fail('failed', saved, provider)

  const result = await completeProviderSignIn(exchanged.identity, {
    linkUserId: saved.linkUserId,
    source: isAppPath(saved.redirect) ? 'app' : 'web',
  })
  if (!result.ok) return fail(result.reason === 'no-account' ? 'signed-out' : result.reason, saved, provider)

  if (saved.linkUserId) return go(withParam(saved.redirect, 'connected', provider))

  if (!(await startSession(result.userId))) {
    console.error('[oauth] could not start a session:', getUserAuthConfigError())
    return fail('unavailable', saved, provider)
  }

  const user = await prisma.user.findUnique({ where: { id: result.userId }, select: { isAdmin: true, mustChangePassword: true } })
  if (!result.created) {
    await recordSiteEvent({
      userId: result.userId,
      type: 'account.signin',
      targetType: 'member',
      targetId: result.userId,
      summary: (who) => `${who} signed in with ${provider === 'google' ? 'Google' : 'Apple'}`,
    })
  }

  // The same order as a password sign-in (session-actions.ts signIn): a
  // temporary password from an operator is replaced before anything else.
  if (user?.mustChangePassword) return go('/dashboard/settings?changePassword=1')
  if (isAppPath(saved.redirect)) return go(saved.redirect)
  // New accounts pick their car first, as after an email sign-up.
  if (result.created) return go('/onboarding/vehicle')
  if (user?.isAdmin && saved.redirect === '/dashboard') return go('/admin')
  return go(saved.redirect)
}
