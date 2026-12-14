// src/lib/oauth/state.ts
import 'server-only'

import { createHmac, timingSafeEqual } from 'node:crypto'

import { getServerSecret } from '@/lib/user-auth'

import type { ProviderId } from './providers'

/**
 * What the browser carries across the trip to Google or Apple and back: the
 * state, nonce and PKCE verifier, where to land afterwards, and — when an
 * account is linking a provider from Settings — which account asked.
 *
 * Held in a short-lived, httpOnly, HMAC-signed cookie rather than in the
 * database: nothing to clean up, and a callback without this browser's cookie
 * (a forged link, a replayed code) fails the state comparison.
 *
 * Apple returns with a cross-site POST, which a SameSite=Lax cookie would not
 * ride on, so Apple's cookie is SameSite=None (and therefore Secure).
 */

export const OAUTH_COOKIE = 'plugpk_oauth'
export const OAUTH_COOKIE_MAX_AGE = 10 * 60

export interface OAuthState {
  provider: ProviderId
  state: string
  nonce: string
  verifier: string
  /** Already passed through safeRedirect. */
  redirect: string
  /** Set when a signed-in account is linking this provider. */
  linkUserId: string | null
  /** Unix ms. */
  expiresAt: number
}

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(`oauth-state:${payload}`).digest('base64url')
}

export function sealState(value: OAuthState): string | null {
  const secret = getServerSecret()
  if (!secret) return null
  const payload = Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${payload}.${sign(payload, secret)}`
}

export function openState(raw: string | undefined): OAuthState | null {
  const secret = getServerSecret()
  if (!secret || !raw || raw.length > 4096) return null
  const [payload, signature] = raw.split('.')
  if (!payload || !signature) return null
  const expected = Buffer.from(sign(payload, secret))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const value = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as OAuthState
    if (typeof value.expiresAt !== 'number' || value.expiresAt < Date.now()) return null
    return value
  } catch {
    return null
  }
}

/** Constant-time comparison of the state echoed back with the one in the cookie. */
export function sameState(a: string, b: string): boolean {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right)
}

export function cookieOptions(provider: ProviderId) {
  const secure = process.env.NODE_ENV === 'production' || provider === 'apple'
  return {
    httpOnly: true,
    secure,
    sameSite: provider === 'apple' ? ('none' as const) : ('lax' as const),
    path: '/api/auth',
    maxAge: OAUTH_COOKIE_MAX_AGE,
  }
}
