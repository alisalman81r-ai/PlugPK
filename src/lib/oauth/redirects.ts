// src/lib/oauth/redirects.ts

import { safeRedirect } from '@/lib/safe-redirect'

/**
 * Where a Google / Apple round trip lands. Plain code, no server imports.
 *
 * The mobile app lives under /app-prototype on the same origin, so it signs in
 * through the same routes and is recognised by where it asks to return to.
 */

export const APP_PREFIX = '/app-prototype'

export const isAppPath = (path: string) => path === APP_PREFIX || path.startsWith(`${APP_PREFIX}/`)

/** A same-site path with one query value set, keeping any #fragment where it was. */
export function withParam(path: string, key: string, value: string): string {
  const safe = safeRedirect(path, '/')
  const url = new URL(safe, 'https://plug.invalid')
  url.searchParams.set(key, value)
  return `${url.pathname}${url.search}${url.hash}`
}

/** Short codes a sign-in screen turns into a sentence (see authErrorMessage). */
export type AuthErrorCode =
  | 'unavailable'
  | 'not-configured'
  | 'cancelled'
  | 'expired'
  | 'failed'
  | 'in-use'
  | 'no-email'
  | 'signed-out'
  | 'too-many'
  | 'link-required'

export function authErrorMessage(code: string | null | undefined, provider?: string | null): string | null {
  const who = provider === 'apple' ? 'Apple' : provider === 'google' ? 'Google' : 'that provider'
  switch (code) {
    case 'unavailable':
      return `Signing in with ${who} is not available right now. Please use another way.`
    case 'not-configured':
      return provider === 'apple'
        ? 'Apple sign-in is not set up on this computer yet: add APPLE_CLIENT_ID, APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY to .env (docs/SETUP.md → Sign-in providers). Apple works only on an HTTPS domain, not localhost.'
        : 'Google sign-in is not set up on this computer yet: add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to .env and restart npm run dev (docs/SETUP.md → Sign-in providers).'
    case 'cancelled':
      return `Signing in with ${who} was cancelled.`
    case 'expired':
      return 'That sign-in took too long or was opened in another browser. Please try again.'
    case 'in-use':
      return `That ${who} account is already connected to a different plugpk account.`
    case 'no-email':
      return `${who} did not share a verified email address, so we could not make an account. Try another way.`
    case 'signed-out':
      return 'Sign in first, then connect the account from Settings.'
    case 'too-many':
      return 'Too many attempts. Wait a few minutes and try again.'
    case 'link-required':
      return `This is an operator account. Sign in with your password, then connect ${who} from Settings.`
    case 'failed':
      return `We could not sign you in with ${who}. Please try again.`
    default:
      return null
  }
}
