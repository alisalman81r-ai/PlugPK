// src/lib/app-portal/account.ts
import 'server-only'

import { recordAppEvent } from '@/lib/db/app-api'
import { prisma } from '@/lib/db/client'
import { isIssuedNativeNonce, spendNativeNonce } from '@/lib/db/native-nonce'
import { completeProviderSignIn } from '@/lib/db/oauth-signin'
import { sendMyPhoneCode, verifyMyPhoneCode } from '@/lib/db/phone-actions'
import { checkLimits, clientFingerprint } from '@/lib/db/rate-limit'
import { changeMyPassword, getCurrentProfile, signOutEverywhere, updateMyProfile } from '@/lib/db/session-actions'
import { disconnectProvider, getMySignInMethods } from '@/lib/db/sign-in-methods-actions'
import { isProviderId, nativeConfigError, verifyNativeIdToken, type ProviderId } from '@/lib/oauth/providers'
import { authErrorMessage } from '@/lib/oauth/redirects'

/** The request's JSON body. Local, so this module stands on its own. */
type Body = Record<string, unknown>

/**
 * The signed-in account's settings for the phone app, as /dashboard/settings
 * offers them on the website: the ways in (password, Google, Apple), the
 * phone number confirmed on WhatsApp, and the password itself.
 *
 * Every change is the website's own action — getMySignInMethods,
 * disconnectProvider, completeProviderSignIn (linking), updateMyProfile with
 * sendMyPhoneCode / verifyMyPhoneCode, changeMyPassword — which takes the
 * account from the session and keeps its rules: an account never loses its
 * last way in, a number counts only once confirmed, a first password needs no
 * current one.
 *
 * Served from /api/app/session (modes). That route records its own activity,
 * so each change here writes its "… in the app" line.
 */

const label = (provider: ProviderId) => (provider === 'apple' ? 'Apple' : 'Google')

/**
 * An ID token from the phone's Google / Apple sheet, checked as for signing in:
 * configured provider, rate limit, a nonce this server issued, the token's
 * signature, audience, expiry and nonce, then the nonce spent so the pair
 * cannot be replayed. Shared by signing in and by linking.
 */
export async function checkNativeToken(
  provider: ProviderId,
  body: Body,
): Promise<{ ok: true; identity: Extract<Awaited<ReturnType<typeof verifyNativeIdToken>>, { ok: true }>['identity'] } | { ok: false; message: string }> {
  const fail = (code: string) => ({ ok: false as const, message: authErrorMessage(code, provider) ?? 'We could not sign you in.' })

  const configError = nativeConfigError(provider)
  if (configError) {
    console.error(`[oauth:${provider}:app] not configured:`, configError)
    if (process.env.NODE_ENV === 'production') return fail('unavailable')
    return { ok: false, message: `${label(provider)} sign-in is not set up on this server: ${configError}` }
  }

  const limit = await checkLimits([{ key: `oauth-app:ip:${clientFingerprint()}`, limit: 30, windowSeconds: 10 * 60 }])
  if (!limit.allowed) return fail('too-many')

  // The nonce must be one this server issued ({ mode: 'nonce' }) and is spent
  // once the token checks out (src/lib/db/native-nonce.ts).
  if (!isIssuedNativeNonce(body.nonce)) return fail('expired')
  const verified = await verifyNativeIdToken(provider, {
    idToken: String(body.idToken ?? ''),
    rawNonce: body.nonce,
    nameHint: typeof body.name === 'string' ? body.name : null,
  })
  if (!verified.ok) return fail('failed')
  if (!(await spendNativeNonce(body.nonce))) return fail('expired')
  return { ok: true, identity: verified.identity }
}

async function log(userId: string, type: string, summary: (name: string) => string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } })
  await recordAppEvent({ userId, userEmail: user?.email, type, targetType: 'member', targetId: userId, summary: summary(user?.name ?? 'A member') })
}

/** `methods`: what Settings shows under "Sign-in methods" and "Phone". */
async function methods() {
  const [ways, profile] = await Promise.all([getMySignInMethods(), getCurrentProfile()])
  if (!ways || !profile) return { ok: false, message: 'Sign in to change your account.' }
  return {
    ok: true,
    ...ways,
    phone: profile.phone,
    pendingPhone: profile.pendingPhone,
    // Whether this deployment can confirm numbers on WhatsApp at all.
    phoneEnabled: profile.phoneEnabled,
  }
}

/** `link`: connect Google or Apple to this account, from the phone's own sign-in sheet. */
async function link(userId: string, body: Body) {
  if (!isProviderId(body.provider)) return { ok: false, message: 'Unknown provider.' }
  const provider = body.provider
  const checked = await checkNativeToken(provider, body)
  if (!checked.ok) return checked
  const result = await completeProviderSignIn(checked.identity, { linkUserId: userId, source: 'app' })
  if (!result.ok) {
    return { ok: false, message: authErrorMessage(result.reason === 'no-account' ? 'failed' : result.reason, provider) ?? 'Could not connect it.' }
  }
  await log(userId, 'account.link', (name) => `${name} connected ${label(provider)} in the app`)
  return { ok: true }
}

async function disconnect(userId: string, body: Body) {
  const provider = String(body.provider ?? '')
  const result = await disconnectProvider(provider)
  if (result.ok && isProviderId(provider)) await log(userId, 'account.unlink', (name) => `${name} disconnected ${label(provider)} in the app`)
  return result
}

/**
 * `phone`: a new number (or "" to remove it), through updateMyProfile like the
 * Settings form — which keeps the name and city as they are — then the
 * WhatsApp code sent to it. Until the code is entered it is only pending.
 */
async function phone(userId: string, body: Body) {
  const profile = await getCurrentProfile()
  if (!profile) return { ok: false, message: 'Sign in to change your account.' }
  const form = new FormData()
  form.set('name', profile.name)
  form.set('city', profile.city ?? '')
  form.set('phone', typeof body.phone === 'string' ? body.phone.slice(0, 40) : '')
  const saved = await updateMyProfile(form)
  if (!saved.ok) return { ok: false, message: saved.message ?? 'Could not save the number.' }

  // A new number needs confirming: updateMyProfile sends the website to /verify-phone.
  if (!saved.redirectTo?.startsWith('/verify-phone')) {
    await log(userId, 'profile.phone', (name) => `${name} changed their phone number in the app`)
    return { ok: true, needsCode: false }
  }
  const sent = await sendMyPhoneCode()
  return { ok: true, needsCode: true, codeSent: sent.ok, message: sent.message }
}

async function phoneVerify(userId: string, body: Body) {
  const result = await verifyMyPhoneCode(String(body.code ?? '').slice(0, 12))
  if (result.ok) await log(userId, 'profile.phone', (name) => `${name} confirmed a phone number in the app`)
  return result
}

/** `password`: change it, or — for an account made with Google or Apple — set a first one. */
async function password(userId: string, body: Body) {
  const result = await changeMyPassword(String(body.current ?? ''), String(body.password ?? ''))
  if (result.ok) await log(userId, 'account.password', (name) => `${name} changed their password in the app`)
  return { ok: result.ok, message: result.message }
}

/**
 * `signout-all`: ends every session on this account, this phone's included, as
 * Settings → "Sign out of all devices" does on the website. The app is signed
 * out afterwards and needs the password (or Google / Apple) to get back in.
 */
async function signOutAll(userId: string) {
  // Logged first: after the sessions are revoked nothing ties the request to the member.
  await log(userId, 'account.signout-all', (name) => `${name} signed out of all devices from the app`)
  const result = await signOutEverywhere()
  return result.ok ? { ok: true, signedOut: true } : { ok: false, message: result.message }
}

export const ACCOUNT_MODES: Record<string, (userId: string, body: Body) => Promise<unknown>> = {
  methods: () => methods(),
  link,
  disconnect,
  phone,
  'phone-verify': phoneVerify,
  'phone-resend': () => sendMyPhoneCode({ force: true }),
  password,
  'signout-all': signOutAll,
}
