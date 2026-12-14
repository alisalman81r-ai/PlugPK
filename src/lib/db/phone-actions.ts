// src/lib/db/phone-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { isWhatsAppConfigured } from '@/lib/whatsapp'

import { prisma } from './client'
import { confirmPhone, sendPhoneCode } from './phone-verification'
import { checkLimits, clientFingerprint, keyPart, retryMessage } from './rate-limit'
import { getSessionUserId } from './session'
import { recordSiteEvent } from './site-events'

/**
 * The signed-in account confirming its phone number (/verify-phone).
 *
 * Every export is a public POST endpoint, so each one checks the session and
 * its own rate limits. Sending is limited per account, per number and per IP:
 * every WhatsApp message is paid for, and a number must not be flooded.
 */

export interface PhoneActionResult {
  ok: boolean
  message: string
  /** The code is spent (expired or too many tries): only a new one can work. */
  needsNewCode?: boolean
}

const SIGNED_OUT = { ok: false, message: 'Sign in first, then confirm your number.' }
const UNAVAILABLE = { ok: false, message: 'Confirming phone numbers is unavailable right now. Please try again later.' }

/** Sends a code to the account's pending number on WhatsApp. */
export async function sendMyPhoneCode({ force = false }: { force?: boolean } = {}): Promise<PhoneActionResult> {
  const userId = await getSessionUserId()
  if (!userId) return SIGNED_OUT
  if (!isWhatsAppConfigured()) return UNAVAILABLE

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { pendingPhone: true } })
  const phone = user?.pendingPhone
  if (!phone) return { ok: false, message: 'There is no number waiting to be confirmed. Add one in Settings.' }

  const limit = await checkLimits([
    { key: `phone-send:user:${userId}`, limit: 5, windowSeconds: 60 * 60 },
    { key: `phone-send:phone:${keyPart(phone)}`, limit: 5, windowSeconds: 60 * 60 },
    { key: `phone-send:ip:${clientFingerprint()}`, limit: 15, windowSeconds: 60 * 60 },
  ])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many codes sent') }

  const sent = await sendPhoneCode(userId, phone, { force: false })
  if (sent.ok) return { ok: true, message: 'We sent a 6-digit code on WhatsApp.' }
  if (sent.reason === 'cooldown') {
    // Asked twice within a minute (a double click, or the page opening twice):
    // the code already sent is still the live one.
    return force
      ? { ok: false, message: 'A code was sent less than a minute ago. Check WhatsApp, or wait a moment and ask again.' }
      : { ok: true, message: 'We sent a 6-digit code on WhatsApp.' }
  }
  if (sent.reason === 'config') return UNAVAILABLE
  return {
    ok: false,
    message: 'We could not send the WhatsApp message. Check that the number uses WhatsApp, then send a new code.',
  }
}

/** Checks the code; on success the pending number becomes the account's phone. */
export async function verifyMyPhoneCode(rawCode: string): Promise<PhoneActionResult> {
  const userId = await getSessionUserId()
  if (!userId) return SIGNED_OUT

  const code = String(rawCode ?? '').replace(/\s+/g, '')
  if (!/^\d{6}$/.test(code)) return { ok: false, message: 'Enter the 6-digit code from WhatsApp.' }

  const limit = await checkLimits([
    { key: `phone-code:user:${userId}`, limit: 15, windowSeconds: 15 * 60 },
    { key: `phone-code:ip:${clientFingerprint()}`, limit: 50, windowSeconds: 15 * 60 },
  ])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many tries') }

  const result = await confirmPhone(userId, code)
  if (!result.ok) {
    switch (result.reason) {
      case 'wrong':
        return {
          ok: false,
          message: `That code is not right. ${result.attemptsLeft} ${result.attemptsLeft === 1 ? 'try' : 'tries'} left.`,
        }
      case 'expired':
        return { ok: false, needsNewCode: true, message: 'That code has expired. Send a new one.' }
      case 'too-many':
        return { ok: false, needsNewCode: true, message: 'Too many wrong tries. Send a new code.' }
      case 'in-use':
        return { ok: false, message: 'Another account has already confirmed this number. Use a different number in Settings.' }
      case 'no-number':
        return { ok: false, message: 'There is no number waiting to be confirmed. Add one in Settings.' }
      default:
        return { ok: false, needsNewCode: true, message: 'There is no active code for this number. Send a new one.' }
    }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/settings')
  await recordSiteEvent({
    userId,
    type: 'account.phone',
    targetType: 'member',
    targetId: userId,
    summary: (who) => `${who} confirmed their phone number`,
  })
  return { ok: true, message: 'Your number is confirmed. You can now sign in with it.' }
}
