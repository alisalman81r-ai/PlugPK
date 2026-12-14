// src/lib/db/phone-verification.ts
import 'server-only'

import { Prisma } from '@prisma/client'

import { sendWhatsAppCode } from '@/lib/whatsapp'

import { prisma } from './client'
import { createCode, discardCode, redeemCode, type CheckCodeResult, type SendCodeResult } from './email-verification'

/**
 * Confirming a phone number with a six-digit code sent on WhatsApp.
 *
 * A number someone types (at sign-up or in Settings) is kept as the account's
 * `pendingPhone`. It becomes `phone` — the unique column phone sign-in reads —
 * only once the code sent to it is entered. So:
 *
 *   - nobody can sign in with, or block, a number they cannot receive
 *     WhatsApp messages on;
 *   - two accounts may both be waiting on one number; whichever confirms it
 *     holds it, and the other is told it is taken.
 *
 * Codes use the same table and rules as the email codes
 * (email-verification.ts): HMAC-stored, 10 minutes, 5 tries, used once, one
 * live code per account. The hash binds the number too, so a code sent to one
 * number cannot confirm another typed in after it went out.
 *
 * Not a 'use server' module: the public actions in phone-actions.ts call it
 * behind their rate limits.
 */

/** Sends a code to the account's pending number. */
export async function sendPhoneCode(userId: string, phone: string, { force = false } = {}): Promise<SendCodeResult> {
  const created = await createCode('phone-code', userId, { bind: phone, force })
  if (!created.ok) return created

  const sent = await sendWhatsAppCode(phone, created.code)
  if (!sent.ok) {
    await discardCode(created.id)
    return { ok: false, reason: 'send-failed' }
  }
  return { ok: true, response: sent.response }
}

export type ConfirmPhoneResult =
  | { ok: true; phone: string }
  | Exclude<CheckCodeResult, { ok: true }>
  | { ok: false; reason: 'no-number' | 'in-use' }

/**
 * Checks the code against the account's pending number and, if right, makes
 * that number the account's phone. Fails with 'in-use' when another account
 * confirmed the same number first.
 */
export async function confirmPhone(userId: string, rawCode: string): Promise<ConfirmPhoneResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { pendingPhone: true } })
  const phone = user?.pendingPhone
  if (!phone) return { ok: false, reason: 'no-number' }
  // Checked first so the code is not spent on a number that cannot be had;
  // the unique index below still settles two confirmations racing.
  if (await phoneTakenByOther(phone, userId)) return { ok: false, reason: 'in-use' }

  const result = await redeemCode('phone-code', userId, rawCode, phone)
  if (!result.ok) return result

  try {
    // Conditional on the number still being the one the code was for.
    const updated = await prisma.user.updateMany({
      where: { id: userId, pendingPhone: phone },
      data: { phone, pendingPhone: null, phoneVerifiedAt: new Date() },
    })
    if (updated.count !== 1) return { ok: false, reason: 'none' }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, reason: 'in-use' }
    }
    throw error
  }
  return { ok: true, phone }
}

/** Whether a confirmed account other than `exceptUserId` already holds the number. */
export async function phoneTakenByOther(phone: string, exceptUserId: string | null): Promise<boolean> {
  const holder = await prisma.user.findUnique({ where: { phone }, select: { id: true } })
  return !!holder && holder.id !== exceptUserId
}
