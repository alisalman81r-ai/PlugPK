// src/lib/db/booking-token.ts
import 'server-only'

import { randomBytes } from 'node:crypto'

/**
 * The secret in a booking's check-in QR: 18 random bytes, URL-safe. It is the
 * only thing in the QR, so a code photographed or shared cannot be guessed
 * from a booking id, and opening it still needs the host to be signed in.
 */
export function newCheckInToken(): string {
  return randomBytes(18).toString('base64url')
}

/** The short code printed under the QR, for typing in when a camera will not scan. */
export function shortCode(token: string): string {
  return token.replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase()
}
