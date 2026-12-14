// src/lib/oauth/jwt.ts
import 'server-only'

import { createHash, createPrivateKey, createPublicKey, randomBytes, sign, verify, type JsonWebKey } from 'node:crypto'

/**
 * The few pieces of JWT handling that Google and Apple sign-in need, on
 * node:crypto alone — no JOSE library for one RS256 check and one ES256
 * signature.
 *
 *   verifyIdToken   checks an ID token's signature against the provider's
 *                   published keys, then its issuer, audience, expiry and
 *                   nonce. Every claim is checked; nothing is trusted because
 *                   it arrived over TLS.
 *   signEs256       the client secret Apple asks for is a short JWT signed
 *                   with the developer's .p8 key.
 *
 * Kept free of Next and Prisma so scripts/verify-auth.ts can exercise it with
 * keys it generates itself.
 */

export interface Jwk extends JsonWebKey {
  kid?: string
  alg?: string
}

export type KeyLookup = (kid: string) => Promise<Jwk | null>

export interface IdTokenClaims {
  iss: string
  sub: string
  aud: string | string[]
  exp: number
  iat?: number
  nonce?: string
  email?: string
  /** Google sends a boolean; Apple sends "true" / "false" as a string. */
  email_verified?: boolean | string
  name?: string
  given_name?: string
  family_name?: string
  is_private_email?: boolean | string
}

export type VerifyFailure = 'malformed' | 'algorithm' | 'unknown-key' | 'signature' | 'issuer' | 'audience' | 'expired' | 'nonce'

export type VerifyResult = { ok: true; claims: IdTokenClaims } | { ok: false; reason: VerifyFailure }

const b64url = (input: Buffer | string) => Buffer.from(input).toString('base64url')

function decodeJson<T>(part: string): T | null {
  try {
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'))
    return value && typeof value === 'object' ? (value as T) : null
  } catch {
    return null
  }
}

/** Clock skew allowed between us and the provider. */
const SKEW_SECONDS = 60

export async function verifyIdToken(
  token: string,
  /**
   * `audience`: one client id, or several when the same provider is reached
   * from more than one client (the website, and the phone app signing in
   * natively — see verifyNativeIdToken in providers.ts). Empty ids never match.
   */
  expect: { issuers: string[]; audience: string | string[]; nonce: string | null; lookupKey: KeyLookup; now?: number },
): Promise<VerifyResult> {
  const parts = typeof token === 'string' ? token.split('.') : []
  if (parts.length !== 3 || token.length > 8192) return { ok: false, reason: 'malformed' }
  const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]

  const header = decodeJson<{ alg?: string; kid?: string }>(headerPart)
  const claims = decodeJson<IdTokenClaims>(payloadPart)
  if (!header || !claims) return { ok: false, reason: 'malformed' }

  // Both providers sign ID tokens with RS256. Anything else — "none" above
  // all — is refused before a key is even looked up.
  if (header.alg !== 'RS256') return { ok: false, reason: 'algorithm' }
  if (!header.kid) return { ok: false, reason: 'unknown-key' }

  const jwk = await expect.lookupKey(header.kid)
  if (!jwk || jwk.kty !== 'RSA') return { ok: false, reason: 'unknown-key' }

  let valid = false
  try {
    const key = createPublicKey({ key: jwk, format: 'jwk' })
    valid = verify('RSA-SHA256', Buffer.from(`${headerPart}.${payloadPart}`), key, Buffer.from(signaturePart, 'base64url'))
  } catch {
    valid = false
  }
  if (!valid) return { ok: false, reason: 'signature' }

  if (!expect.issuers.includes(claims.iss)) return { ok: false, reason: 'issuer' }
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  const accepted = (Array.isArray(expect.audience) ? expect.audience : [expect.audience]).filter(Boolean)
  if (!audiences.some((aud) => accepted.includes(aud))) return { ok: false, reason: 'audience' }

  const now = Math.floor((expect.now ?? Date.now()) / 1000)
  if (typeof claims.exp !== 'number' || claims.exp + SKEW_SECONDS < now) return { ok: false, reason: 'expired' }
  if (typeof claims.iat === 'number' && claims.iat - SKEW_SECONDS > now) return { ok: false, reason: 'expired' }

  if (expect.nonce !== null && claims.nonce !== expect.nonce) return { ok: false, reason: 'nonce' }
  if (typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 255) return { ok: false, reason: 'malformed' }

  return { ok: true, claims }
}

/** Accepts a PEM with real or "\n"-escaped line breaks, as env files tend to hold them. */
export function readPrivateKey(pem: string) {
  return createPrivateKey(pem.replace(/\\n/g, '\n').trim())
}

/** A compact JWT signed with ES256 (P-256, raw r||s signature as JOSE requires). */
export function signEs256(header: Record<string, unknown>, payload: Record<string, unknown>, privateKeyPem: string): string {
  const input = `${b64url(JSON.stringify({ ...header, alg: 'ES256' }))}.${b64url(JSON.stringify(payload))}`
  const signature = sign('sha256', Buffer.from(input), { key: readPrivateKey(privateKeyPem), dsaEncoding: 'ieee-p1363' })
  return `${input}.${b64url(signature)}`
}

// ─── Small random values for the redirect round trip ────

export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url')

/** PKCE S256: the challenge sent out for a verifier kept back. */
export const pkceChallenge = (verifier: string) => createHash('sha256').update(verifier).digest('base64url')

// ─── Provider key sets ──────────────────────────────────

const keyCache = new Map<string, { keys: Jwk[]; fetchedAt: number }>()
const KEYS_TTL_MS = 60 * 60 * 1000
/**
 * The least time between two fetches of one key set. A token naming an
 * unknown key forces a refetch; without a floor, anyone posting tokens with
 * made-up key ids would make this server fetch the provider's keys on every
 * request.
 */
const KEYS_MIN_REFETCH_MS = 60 * 1000

/**
 * Looks a key up in a provider's published key set, cached for an hour and
 * fetched again at once when a token names a key the cache does not have —
 * which is what a key rotation looks like from here.
 */
export function jwksLookup(url: string): KeyLookup {
  return async (kid) => {
    const find = (keys: Jwk[]) => keys.find((key) => key.kid === kid) ?? null
    const cached = keyCache.get(url)
    if (cached && Date.now() - cached.fetchedAt < KEYS_TTL_MS) {
      const hit = find(cached.keys)
      if (hit) return hit
    }
    if (cached && Date.now() - cached.fetchedAt < KEYS_MIN_REFETCH_MS) return null
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8_000), cache: 'no-store' })
      if (!response.ok) return cached ? find(cached.keys) : null
      const body = (await response.json()) as { keys?: Jwk[] }
      const keys = Array.isArray(body.keys) ? body.keys : []
      keyCache.set(url, { keys, fetchedAt: Date.now() })
      return find(keys)
    } catch {
      return cached ? find(cached.keys) : null
    }
  }
}
