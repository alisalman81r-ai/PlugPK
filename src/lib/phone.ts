// src/lib/phone.ts

/**
 * Phone numbers as a sign-in identifier, next to the email.
 *
 * Stored once, in E.164 (+923001234567), so "0300 1234567", "+92-300-1234567"
 * and "00923001234567" all find the same account. A number without a country
 * code is read as Pakistani. Plain synchronous code, shared by the forms and
 * the server, so what a form accepts is what the server stores.
 *
 * Formatting only. A number becomes a sign-in identifier once its owner
 * enters the code sent to it on WhatsApp (src/lib/db/phone-verification.ts);
 * until then it is held as User.pendingPhone. The password is still what
 * proves who is signing in.
 */

export type PhoneCheck = { ok: true; value: string } | { ok: false; message: string }

export const PHONE_EXAMPLE = '0300 1234567'

export function normalizePhone(raw: unknown): PhoneCheck {
  const text = typeof raw === 'string' ? raw.trim() : ''
  if (!text) return { ok: false, message: 'Enter your phone number.' }
  if (text.length > 30 || !/^[\d\s+().-]+$/.test(text)) {
    return { ok: false, message: `Enter a valid phone number, like ${PHONE_EXAMPLE}.` }
  }

  let digits = text.replace(/\D/g, '')
  if (text.startsWith('+')) {
    // already international
  } else if (digits.startsWith('00')) {
    digits = digits.slice(2)
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = `92${digits.slice(1)}`
  } else if (digits.length === 10 && digits.startsWith('3')) {
    digits = `92${digits}`
  }

  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) {
    return { ok: false, message: `Enter a valid phone number, like ${PHONE_EXAMPLE}.` }
  }
  // A Pakistani number must be a mobile: +92 3xx xxxxxxx.
  if (digits.startsWith('92') && !/^923\d{9}$/.test(digits)) {
    return { ok: false, message: `Enter a Pakistani mobile number, like ${PHONE_EXAMPLE}.` }
  }
  return { ok: true, value: `+${digits}` }
}

/** +923001234567 → +92 300 1234567, for showing back to the person. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return ''
  const match = /^\+92(3\d{2})(\d{7})$/.exec(e164)
  return match ? `+92 ${match[1]} ${match[2]}` : e164
}

/** Whether a sign-in identifier was typed as an email rather than a number. */
export const looksLikeEmail = (identifier: string) => identifier.includes('@')
