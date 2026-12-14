// src/lib/db/native-nonce.ts
import 'server-only'

import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

import { Prisma } from '@prisma/client'

import { getServerSecret } from '@/lib/user-auth'

import { prisma } from './client'

/**
 * Nonces for the phone app's native Google / Apple sign-in, issued by this
 * server and accepted once.
 *
 * A nonce the app makes up itself proves nothing to the server: Google puts
 * the raw value inside the ID token, so anyone who captures the token also
 * has the nonce, and could replay the pair until the token expires. So the
 * app first asks for one (POST /api/app/session { mode: 'nonce' }), hands it
 * to the system sign-in sheet, and sends it back with the token.
 *
 *   - It is HMAC-signed with the server secret and carries its own expiry, so
 *     issuing it stores nothing; a forged or stale one is refused.
 *   - It is spent on first use: a row keyed by its hash is inserted into
 *     RateLimit (the table's unique key does the work), so the same token and
 *     nonce cannot sign in twice.
 */

const LIFETIME_MS = 10 * 60 * 1000

function sign(body: string, secret: string) {
  return createHmac('sha256', secret).update(`native-nonce:${body}`).digest('base64url')
}

/** A fresh nonce, or null when the server has no secret configured. */
export function issueNativeNonce(): string | null {
  const secret = getServerSecret()
  if (!secret) return null
  const body = `${randomBytes(24).toString('base64url')}.${Date.now() + LIFETIME_MS}`
  return `${body}.${sign(body, secret)}`
}

/** Whether the nonce is one this server issued and has not expired. Does not spend it. */
export function isIssuedNativeNonce(raw: unknown): raw is string {
  const secret = getServerSecret()
  if (!secret || typeof raw !== 'string' || raw.length > 200) return false
  const parts = raw.split('.')
  if (parts.length !== 3) return false
  const [random, expiry, signature] = parts as [string, string, string]
  const expected = Buffer.from(sign(`${random}.${expiry}`, secret))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return false
  const expiresAt = Number(expiry)
  return Number.isFinite(expiresAt) && expiresAt > Date.now()
}

/** Spends an issued nonce. False when it was already used (a replay). */
export async function spendNativeNonce(raw: string): Promise<boolean> {
  const expiresAt = Number(raw.split('.')[1])
  const key = `native-nonce:${createHash('sha256').update(raw).digest('base64url')}`
  // Spent nonces are only needed until they expire, after which the
  // signature check refuses them anyway.
  await prisma.rateLimit.deleteMany({ where: { key: { startsWith: 'native-nonce:' }, resetAt: { lt: new Date() } } })
  try {
    await prisma.rateLimit.create({ data: { key, count: 1, resetAt: new Date(expiresAt) } })
    return true
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return false
    throw error
  }
}
