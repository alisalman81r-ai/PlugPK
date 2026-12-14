// src/lib/whatsapp.ts
import 'server-only'

/**
 * Six-digit codes sent on WhatsApp through Meta's WhatsApp Cloud API
 * (https://developers.facebook.com/docs/whatsapp/cloud-api/guides/send-message-templates).
 *
 *   WHATSAPP_ACCESS_TOKEN     a permanent System User token with the
 *                             whatsapp_business_messaging permission.
 *   WHATSAPP_PHONE_NUMBER_ID  the id of the sending number (WhatsApp Manager →
 *                             API Setup), not the number itself.
 *   WHATSAPP_TEMPLATE_NAME    an approved template of the AUTHENTICATION
 *                             category with a "Copy code" button.
 *                             Default: plugpk_verification.
 *   WHATSAPP_TEMPLATE_LANG    the template's language code. Default: en.
 *   WHATSAPP_API_VERSION      Graph API version. Default: v23.0.
 *
 * Meta only sends a business-initiated message from a pre-approved template,
 * and an authentication template carries the code twice: once in the body and
 * once as the parameter of its copy-code button.
 *
 * As with email (src/lib/email.ts), there is no console fallback: a code in a
 * log is a code anyone with log access can use. While WhatsApp is not set up,
 * the sign-up and Settings forms do not offer a phone number at all.
 *
 * Nothing secret is logged — not the token, not the code, not the number.
 */

const TIMEOUT_MS = 15_000

const env = (name: string) => process.env[name]?.trim() || ''

/** Null when codes can be sent on WhatsApp; otherwise which setting is missing. */
export function getWhatsAppConfigError(): string | null {
  for (const key of ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'] as const) {
    if (!env(key)) return `${key} is not set.`
  }
  return null
}

/** Whether phone numbers can be offered and confirmed on this deployment. */
export const isWhatsAppConfigured = () => getWhatsAppConfigError() === null

export interface WhatsAppSendResult {
  ok: boolean
  /** Meta's id for the accepted message, e.g. "whatsapp:wamid.HBg…". */
  response?: string
}

/** Sends `code` to an E.164 number (+923001234567) using the authentication template. */
export async function sendWhatsAppCode(toE164: string, code: string): Promise<WhatsAppSendResult> {
  const configError = getWhatsAppConfigError()
  if (configError) {
    console.error('[whatsapp] not sent:', configError)
    return { ok: false }
  }
  if (!/^\+\d{8,15}$/.test(toE164) || !/^\d{6}$/.test(code)) return { ok: false }

  const version = env('WHATSAPP_API_VERSION') || 'v23.0'
  const endpoint = `https://graph.facebook.com/${encodeURIComponent(version)}/${encodeURIComponent(env('WHATSAPP_PHONE_NUMBER_ID'))}/messages`

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env('WHATSAPP_ACCESS_TOKEN')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        // The Cloud API takes the number without its leading +.
        to: toE164.slice(1),
        type: 'template',
        template: {
          name: env('WHATSAPP_TEMPLATE_NAME') || 'plugpk_verification',
          language: { code: env('WHATSAPP_TEMPLATE_LANG') || 'en' },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      }),
      signal: controller.signal,
      cache: 'no-store',
    })

    const body = (await res.json().catch(() => null)) as
      | { messages?: { id?: string }[]; error?: { code?: number; type?: string } }
      | null
    const id = body?.messages?.[0]?.id
    if (!res.ok || !id) {
      // Meta's numeric error code only (e.g. 131026 "not on WhatsApp", 132001
      // "template does not exist"); the message text can quote the number.
      console.error('[whatsapp] Meta refused the message:', res.status, body?.error?.code ?? 'no error code')
      return { ok: false }
    }
    return { ok: true, response: `whatsapp:${id}` }
  } catch (error) {
    const reason = error instanceof Error && error.name === 'AbortError' ? `timeout after ${TIMEOUT_MS} ms` : 'network error'
    console.error('[whatsapp] send failed:', reason)
    return { ok: false }
  } finally {
    clearTimeout(timeout)
  }
}
