// src/app/api/auth/[provider]/start/route.ts
//
// Sends the browser to Google or Apple.
//
//   /api/auth/google/start?redirect=/map            sign in (or sign up)
//   /api/auth/apple/start?link=1&redirect=/dashboard/settings
//                                                   connect to the signed-in account
//
// The state, nonce and PKCE verifier go into a signed, short-lived cookie
// (src/lib/oauth/state.ts) that the callback checks.

import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'

import { checkLimits, clientFingerprint } from '@/lib/db/rate-limit'
import { getSessionUserId } from '@/lib/db/session'
import { authorizeUrl, callbackUrl, isProviderId, providerConfigError, siteOrigin } from '@/lib/oauth/providers'
import { isAppPath, withParam } from '@/lib/oauth/redirects'
import { OAUTH_COOKIE, OAUTH_COOKIE_MAX_AGE, cookieOptions, sealState } from '@/lib/oauth/state'
import { randomToken } from '@/lib/oauth/jwt'
import { safeRedirect } from '@/lib/safe-redirect'

export const dynamic = 'force-dynamic'

export async function GET(request: Request, { params }: { params: { provider: string } }) {
  const url = new URL(request.url)
  const origin = siteOrigin(request.url)
  const link = url.searchParams.get('link') === '1'
  const redirect = safeRedirect(url.searchParams.get('redirect'), link ? '/dashboard/settings' : '/dashboard')
  const provider = params.provider

  const fail = (code: string) => {
    const back = link || isAppPath(redirect) ? redirect : withParam('/login', 'redirect', redirect)
    const target = withParam(withParam(back, 'auth_error', code), 'auth_provider', isProviderId(provider) ? provider : '')
    return NextResponse.redirect(new URL(target, origin), 303)
  }

  if (!isProviderId(provider)) return fail('unavailable')
  const configError = providerConfigError(provider)
  if (configError) {
    console.error(`[oauth:${provider}] not configured:`, configError)
    // Locally, say what to set; in production, only that it is unavailable.
    return fail(process.env.NODE_ENV === 'production' ? 'unavailable' : 'not-configured')
  }

  const limit = await checkLimits([{ key: `oauth-start:ip:${clientFingerprint()}`, limit: 30, windowSeconds: 10 * 60 }])
  if (!limit.allowed) return fail('too-many')

  let linkUserId: string | null = null
  if (link) {
    linkUserId = await getSessionUserId()
    if (!linkUserId) return fail('signed-out')
  }

  const state = randomToken()
  const nonce = randomToken()
  const verifier = randomToken(48)
  const sealed = sealState({
    provider,
    state,
    nonce,
    verifier,
    redirect,
    linkUserId,
    expiresAt: Date.now() + OAUTH_COOKIE_MAX_AGE * 1000,
  })
  if (!sealed) {
    console.error('[oauth] no server secret: SESSION_SECRET is not set')
    return fail('unavailable')
  }

  cookies().set(OAUTH_COOKIE, sealed, cookieOptions(provider))
  return NextResponse.redirect(
    authorizeUrl(provider, { state, nonce, verifier, redirectUri: callbackUrl(provider, origin) }),
    303,
  )
}
