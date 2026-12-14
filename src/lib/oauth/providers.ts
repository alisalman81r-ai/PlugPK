// src/lib/oauth/providers.ts
import 'server-only'

import { createHash } from 'node:crypto'

import { PROVIDERS, type ProviderId } from './providers-public'
import { jwksLookup, pkceChallenge, signEs256, verifyIdToken, type IdTokenClaims, type VerifyFailure } from './jwt'

/**
 * Google and Apple as sign-in providers: where to send someone, and how to
 * turn the code they come back with into a verified identity.
 *
 * Both are plain OpenID Connect authorization-code flows. Each is offered only
 * when its credentials are set; with none, the buttons do not appear.
 *
 *   APP_URL                 the site's public origin, e.g. https://plug.pk —
 *                           the redirect URIs registered with both providers
 *                           are built from it. Falls back to the request's own
 *                           origin, which is right locally and on previews.
 *
 *   GOOGLE_CLIENT_ID        Google Cloud → APIs & Services → Credentials →
 *   GOOGLE_CLIENT_SECRET    OAuth client ID (Web application). Authorised
 *                           redirect URI: <APP_URL>/api/auth/google/callback
 *
 *   APPLE_CLIENT_ID         the Services ID (not the App ID), e.g. pk.plug.web
 *   APPLE_TEAM_ID           the 10-character team id
 *   APPLE_KEY_ID            the id of a "Sign in with Apple" key
 *   APPLE_PRIVATE_KEY       that key's .p8 contents (PEM; "\n" escapes are fine)
 *                           Return URL: <APP_URL>/api/auth/apple/callback
 *
 * The phone app signs in natively (the system's Google / Apple sheet) and
 * sends the ID token it gets to /api/app/session — see verifyNativeIdToken:
 *
 *   GOOGLE_IOS_CLIENT_ID    the iOS OAuth client (Credentials → iOS). The app
 *                           also names GOOGLE_CLIENT_ID as its server client,
 *                           so its tokens may carry either id as audience.
 *   APPLE_APP_ID            the app's bundle id, e.g. pk.plug.app — what a
 *                           native Apple ID token is issued to. No key needed.
 */

export { isProviderId, PROVIDER_LABEL, PROVIDERS, type ProviderId } from './providers-public'

const env = (name: string) => process.env[name]?.trim() || ''

export function providerConfigError(provider: ProviderId): string | null {
  const keys =
    provider === 'google'
      ? ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
      : ['APPLE_CLIENT_ID', 'APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY']
  for (const key of keys) if (!env(key)) return `${key} is not set.`
  return null
}

/**
 * The providers whose credentials are set, for the sign-in screens.
 *
 * In development every provider is listed even without credentials, so the
 * buttons can be seen and tried locally; pressing one that is not set up
 * returns to the form saying which variables it needs ('not-configured').
 * Production lists only the configured ones — a button there must work.
 */
export function enabledProviders(): ProviderId[] {
  if (process.env.NODE_ENV !== 'production') return [...PROVIDERS]
  return PROVIDERS.filter((provider) => providerConfigError(provider) === null)
}

export function siteOrigin(requestUrl: string): string {
  const configured = env('APP_URL').replace(/\/+$/, '')
  if (configured) return configured
  return new URL(requestUrl).origin
}

export const callbackUrl = (provider: ProviderId, origin: string) => `${origin}/api/auth/${provider}/callback`

const GOOGLE = {
  authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
  token: 'https://oauth2.googleapis.com/token',
  keys: 'https://www.googleapis.com/oauth2/v3/certs',
  issuers: ['https://accounts.google.com', 'accounts.google.com'],
}

const APPLE = {
  authorize: 'https://appleid.apple.com/auth/authorize',
  token: 'https://appleid.apple.com/auth/token',
  keys: 'https://appleid.apple.com/auth/keys',
  issuers: ['https://appleid.apple.com'],
}

const googleKeys = jwksLookup(GOOGLE.keys)
const appleKeys = jwksLookup(APPLE.keys)

export interface AuthorizeParams {
  state: string
  nonce: string
  /** PKCE verifier; Google only — Apple's web flow authenticates with the client secret instead. */
  verifier: string
  redirectUri: string
}

export function authorizeUrl(provider: ProviderId, params: AuthorizeParams): string {
  if (provider === 'google') {
    const url = new URL(GOOGLE.authorize)
    url.search = new URLSearchParams({
      client_id: env('GOOGLE_CLIENT_ID'),
      redirect_uri: params.redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: params.state,
      nonce: params.nonce,
      code_challenge: pkceChallenge(params.verifier),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString()
    return url.toString()
  }

  // Asking Apple for name or email requires form_post: Apple then POSTs the
  // result back instead of redirecting with a query string.
  const url = new URL(APPLE.authorize)
  url.search = new URLSearchParams({
    client_id: env('APPLE_CLIENT_ID'),
    redirect_uri: params.redirectUri,
    response_type: 'code',
    response_mode: 'form_post',
    scope: 'name email',
    state: params.state,
    nonce: params.nonce,
  }).toString()
  return url.toString()
}

/** Apple's client secret: an ES256 JWT, good for five minutes, made fresh for each exchange. */
function appleClientSecret(): string {
  const now = Math.floor(Date.now() / 1000)
  return signEs256(
    { kid: env('APPLE_KEY_ID') },
    { iss: env('APPLE_TEAM_ID'), iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: env('APPLE_CLIENT_ID') },
    env('APPLE_PRIVATE_KEY'),
  )
}

/** Who signed in, as far as the provider vouches for it. */
export interface ProviderIdentity {
  provider: ProviderId
  subject: string
  /** Lower-cased, or null when the provider gave none. */
  email: string | null
  /** True only when the provider says it checked the address. */
  emailVerified: boolean
  name: string | null
}

export type ExchangeResult = { ok: true; identity: ProviderIdentity } | { ok: false; reason: 'exchange' | VerifyFailure }

const truthy = (value: unknown) => value === true || value === 'true'

function identityFrom(provider: ProviderId, claims: IdTokenClaims, nameHint: string | null): ProviderIdentity {
  const email = typeof claims.email === 'string' && claims.email.length <= 254 ? claims.email.trim().toLowerCase() : null
  const name =
    (typeof claims.name === 'string' && claims.name.trim()) ||
    [claims.given_name, claims.family_name].filter((part) => typeof part === 'string' && part.trim()).join(' ').trim() ||
    nameHint ||
    null
  return {
    provider,
    subject: claims.sub,
    email,
    emailVerified: !!email && truthy(claims.email_verified),
    name: name ? name.slice(0, 80) : null,
  }
}

/**
 * Trades the authorization code for tokens and verifies the ID token.
 * `nameHint` is the name Apple posts alongside the code — only on the very
 * first sign-in, and never inside the token itself.
 */
export async function exchangeCode(
  provider: ProviderId,
  { code, verifier, nonce, redirectUri, nameHint = null }: { code: string; verifier: string; nonce: string; redirectUri: string; nameHint?: string | null },
): Promise<ExchangeResult> {
  if (!code || code.length > 2048) return { ok: false, reason: 'exchange' }

  const body =
    provider === 'google'
      ? new URLSearchParams({
          client_id: env('GOOGLE_CLIENT_ID'),
          client_secret: env('GOOGLE_CLIENT_SECRET'),
          code,
          code_verifier: verifier,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        })
      : new URLSearchParams({
          client_id: env('APPLE_CLIENT_ID'),
          client_secret: appleClientSecret(),
          code,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
        })

  let idToken: string | undefined
  try {
    const response = await fetch(provider === 'google' ? GOOGLE.token : APPLE.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    const json = (await response.json().catch(() => null)) as { id_token?: string; error?: string } | null
    if (!response.ok || !json?.id_token) {
      // The provider's error code only ("invalid_grant"); never the code or the secret.
      console.error(`[oauth:${provider}] token exchange refused:`, response.status, json?.error ?? '')
      return { ok: false, reason: 'exchange' }
    }
    idToken = json.id_token
  } catch (error) {
    console.error(`[oauth:${provider}] token exchange failed:`, error instanceof Error ? error.message : 'unknown error')
    return { ok: false, reason: 'exchange' }
  }

  const verified = await verifyIdToken(idToken, {
    issuers: provider === 'google' ? GOOGLE.issuers : APPLE.issuers,
    audience: env(provider === 'google' ? 'GOOGLE_CLIENT_ID' : 'APPLE_CLIENT_ID'),
    nonce,
    lookupKey: provider === 'google' ? googleKeys : appleKeys,
  })
  if (!verified.ok) {
    console.error(`[oauth:${provider}] ID token rejected:`, verified.reason)
    return { ok: false, reason: verified.reason }
  }
  return { ok: true, identity: identityFrom(provider, verified.claims, nameHint) }
}

// ─── The phone app: native sign-in ──────────────────────

/**
 * What the app may verify natively. Google needs a client the token can be
 * issued to; Apple needs the app's bundle id. As with enabledProviders, a
 * development server lists both so the buttons can be seen and tried.
 */
export function nativeProviders(): ProviderId[] {
  if (process.env.NODE_ENV !== 'production') return [...PROVIDERS]
  return PROVIDERS.filter((provider) =>
    provider === 'google' ? !!(env('GOOGLE_CLIENT_ID') || env('GOOGLE_IOS_CLIENT_ID')) : !!env('APPLE_APP_ID'),
  )
}

/** Which variables a native sign-in is missing, for a development server's reply. */
export function nativeConfigError(provider: ProviderId): string | null {
  if (provider === 'google') {
    return env('GOOGLE_CLIENT_ID') || env('GOOGLE_IOS_CLIENT_ID') ? null : 'GOOGLE_CLIENT_ID or GOOGLE_IOS_CLIENT_ID is not set.'
  }
  return env('APPLE_APP_ID') ? null : 'APPLE_APP_ID is not set.'
}

/**
 * Verifies an ID token the phone app got from the system sign-in sheet.
 *
 * No code exchange: the token is checked on its own, exactly as the web
 * flow checks the one it trades for — signature against the provider's keys,
 * issuer, audience (this deployment's own client ids only), expiry and nonce.
 *
 *   `rawNonce`  the random value the app generated (required, 16+ chars). Apple puts its SHA-256
 *               (hex) in the token, since the app hands Apple the hash;
 *               Google puts the value itself.
 *   `nameHint`  Apple gives the app the person's name on the first sign-in
 *               only, outside the token.
 */
export async function verifyNativeIdToken(
  provider: ProviderId,
  { idToken, rawNonce, nameHint = null }: { idToken: string; rawNonce: string | null; nameHint?: string | null },
): Promise<ExchangeResult> {
  if (typeof idToken !== 'string' || !idToken || idToken.length > 8192) return { ok: false, reason: 'malformed' }
  // The nonce is required. Without it an ID token captured anywhere (a log,
  // a proxy, another device) could be replayed here until it expires.
  if (typeof rawNonce !== 'string' || rawNonce.length < 16 || rawNonce.length > 512) return { ok: false, reason: 'nonce' }
  const nonce = provider === 'apple' ? createHash('sha256').update(rawNonce).digest('hex') : rawNonce

  const verified = await verifyIdToken(idToken, {
    issuers: provider === 'google' ? GOOGLE.issuers : APPLE.issuers,
    audience: provider === 'google' ? [env('GOOGLE_CLIENT_ID'), env('GOOGLE_IOS_CLIENT_ID')] : [env('APPLE_APP_ID')],
    nonce,
    lookupKey: provider === 'google' ? googleKeys : appleKeys,
  })
  if (!verified.ok) {
    console.error(`[oauth:${provider}:app] ID token rejected:`, verified.reason)
    return { ok: false, reason: verified.reason }
  }
  const hint = typeof nameHint === 'string' ? nameHint.trim().slice(0, 80) || null : null
  return { ok: true, identity: identityFrom(provider, verified.claims, hint) }
}
