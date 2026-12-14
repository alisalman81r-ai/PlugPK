// src/lib/email.ts
import 'server-only'

/**
 * Outgoing email through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email).
 *
 *   RESEND_API_KEY   a Resend API key with "Sending access", re_…
 *   MAIL_FROM        sender shown to recipients, e.g. "plugpk <no-reply@plug.pk>".
 *                    Its domain must be verified in Resend → Domains, or Resend
 *                    refuses the message.
 *
 * Both are required in every environment. There is no "print it to the
 * console instead" fallback: a verification code in a log is a code anyone
 * with log access can use. Sign-up refuses while email is not set up.
 *
 * Plain fetch, not the `resend` SDK: one POST is all this needs, and it keeps
 * a dependency out of the server bundle.
 *
 * Nothing secret is ever logged — not the key, not the message body (which
 * carries the code). Failures log Resend's HTTP status and error name only.
 */

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const TIMEOUT_MS = 15_000

export interface OutgoingEmail {
  to: string
  subject: string
  text: string
  html: string
}

export interface SendResult {
  ok: boolean
  /** Resend's id for the accepted message, e.g. "resend:4ef9a417-…". */
  response?: string
}

/** Null when email can be sent; otherwise which setting is missing. */
export function getEmailConfigError(): string | null {
  for (const key of ['RESEND_API_KEY', 'MAIL_FROM'] as const) {
    if (!process.env[key]?.trim()) return `${key} is not set.`
  }
  return null
}

export async function sendEmail(message: OutgoingEmail): Promise<SendResult> {
  const configError = getEmailConfigError()
  if (configError) {
    console.error('[email] not sent:', configError)
    return { ok: false }
  }

  // Bounded, so a slow API cannot hold a sign-up request open.
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM!.trim(),
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
      }),
      signal: controller.signal,
      cache: 'no-store',
    })

    const body = (await res.json().catch(() => null)) as { id?: string; name?: string; message?: string } | null

    if (!res.ok || !body?.id) {
      // name is Resend's error type (validation_error, invalid_from_address, …).
      // The message text is left out: it can quote the recipient address.
      console.error('[email] Resend refused the message:', res.status, body?.name ?? 'no error name')
      return { ok: false }
    }
    return { ok: true, response: `resend:${body.id}` }
  } catch (error) {
    const reason = error instanceof Error && error.name === 'AbortError' ? `timeout after ${TIMEOUT_MS} ms` : 'network error'
    console.error('[email] Resend send failed:', reason)
    return { ok: false }
  } finally {
    clearTimeout(timeout)
  }
}

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c)
}
