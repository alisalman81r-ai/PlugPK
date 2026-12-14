// src/app/api/app/session/route.ts
//
// The mobile app's account: who is signed in (with everything the app keeps
// per account), signing in or up, confirming the emailed code, resetting a
// forgotten password, and signing out. Google and Apple: the web prototype
// goes through /api/auth/<provider>/start like the website, returning to
// /app-prototype/; the phone app signs in natively and posts the ID token
// here (mode 'google' / 'apple'). Sign-in and sign-up are the
// website's own actions, so the same passwords, rules and rate limits apply,
// and an account made in the app works on the website and the other way round.

import { prisma } from '@/lib/db/client'
import { FORBIDDEN, appSnapshot, json, recordAppEvent, sameOrigin, touchAppActive } from '@/lib/db/app-api'
import {
  registerUser,
  requestPasswordReset,
  resendVerification,
  resetPasswordWithCode,
  verifyEmailCode,
} from '@/lib/db/auth-actions'
import { ACCOUNT_MODES, checkNativeToken } from '@/lib/app-portal/account'
import { issueNativeNonce } from '@/lib/db/native-nonce'
import { completeProviderSignIn } from '@/lib/db/oauth-signin'
import { checkLimits, clientFingerprint } from '@/lib/db/rate-limit'
import { getSessionUserId, startSession } from '@/lib/db/session'
import { signIn, signOut } from '@/lib/db/session-actions'
import { selfLoggedRoute } from '@/lib/db/site-events'
import { enabledProviders, isProviderId, nativeProviders } from '@/lib/oauth/providers'
import { authErrorMessage } from '@/lib/oauth/redirects'
import { getUserAuthConfigError } from '@/lib/user-auth'
import { looksLikeEmail, normalizePhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

/** The signed-in account and its saved state, or `user: null`. */
export async function GET() {
  const snapshot = await appSnapshot()
  const userId = await getSessionUserId()
  if (userId) await touchAppActive(userId)
  // Which providers this deployment offers, so the app shows only those buttons:
  // `providers` for the web prototype's redirect, `native` for the phone app.
  return json({ ...snapshot, auth: { providers: enabledProviders(), native: nativeProviders() } })
}

/**
 * The phone app's Google / Apple sign-in: the ID token from the system sheet,
 * verified here, then the same account rules as the website's callback
 * (completeProviderSignIn: found by provider id, linked by verified email, or
 * made new) and a session as after any sign-in.
 */
async function nativeSignIn(provider: 'google' | 'apple', body: Record<string, unknown>) {
  const fail = (code: string) => json({ ok: false, message: authErrorMessage(code, provider) ?? 'We could not sign you in.' })

  const checked = await checkNativeToken(provider, body)
  if (!checked.ok) return json({ ok: false, message: checked.message })

  const result = await completeProviderSignIn(checked.identity, { linkUserId: null, source: 'app' })
  if (!result.ok) return fail(result.reason === 'no-account' ? 'failed' : result.reason)

  if (!(await startSession(result.userId))) {
    console.error('[oauth:app] could not start a session:', getUserAuthConfigError())
    return fail('unavailable')
  }

  const user = await prisma.user.findUnique({
    where: { id: result.userId },
    select: { id: true, email: true, name: true, mustChangePassword: true },
  })
  if (user) {
    if (result.created) await prisma.user.update({ where: { id: user.id }, data: { lastAppActiveAt: new Date() } })
    const label = provider === 'google' ? 'Google' : 'Apple'
    await recordAppEvent({
      userId: user.id,
      userEmail: user.email,
      type: result.created ? 'account.signup' : 'account.signin',
      targetType: 'member',
      targetId: user.id,
      summary: result.created
        ? `${user.name} created an account in the app with ${label}`
        : `${user.name} signed in on the app with ${label}`,
    })
  }
  // As after a password sign-in: a temporary password from an operator has
  // to be replaced first, on the website.
  return json({ ok: true, created: result.created, mustChangePassword: user?.mustChangePassword === true })
}

/**
 * `{ mode: 'signin' | 'signup', name?, email, password }`
 * `{ mode: 'verify', email, code }`  — the 6-digit code; signs in on success
 * `{ mode: 'resend', email }`        — a new code
 * `{ mode: 'reset-request', email }` — emails a 6-digit password-reset code
 * `{ mode: 'reset', email, code, password }` — sets it; signs in on success
 * `{ mode: 'nonce' }`                — a one-time nonce for the native sign-in sheet
 * `{ mode: 'google' | 'apple', idToken, nonce, name? }` — native sign-in (or sign-up),
 *                                     with a nonce from `mode: 'nonce'`
 *
 * Signed in only — the account's settings (src/lib/app-portal/account.ts):
 * `{ mode: 'methods' }`               — password, linked Google / Apple, phone
 * `{ mode: 'link', provider, idToken, nonce }` — connect Google or Apple
 * `{ mode: 'disconnect', provider }`  — never the last way in
 * `{ mode: 'phone', phone }`          — a new number ("" removes it); sends a WhatsApp code
 * `{ mode: 'phone-verify', code }` / `{ mode: 'phone-resend' }`
 * `{ mode: 'password', current?, password }` — change it, or set a first one
 *
 * This route writes its own activity rows ("… in the app"), so the website
 * actions it calls do not record them again (site-events.ts).
 */
export function POST(request: Request) {
  return selfLoggedRoute(() => handlePost(request))
}

async function handlePost(request: Request) {
  if (!sameOrigin(request)) return FORBIDDEN()

  let body: Record<string, unknown>
  try {
    body = await request.json()
  } catch {
    return json({ ok: false, message: 'Something went wrong. Please try again.' }, 400)
  }

  if (isProviderId(body.mode)) return nativeSignIn(body.mode, body)

  // The signed-in account's own settings (src/lib/app-portal/account.ts).
  const account = typeof body.mode === 'string' ? ACCOUNT_MODES[body.mode] : undefined
  if (account) {
    const userId = await getSessionUserId()
    if (!userId) return json({ ok: false, signedOut: true, message: 'Sign in to change your account.' }, 401)
    return json(await account(userId, body))
  }

  if (body.mode === 'nonce') {
    // A one-time nonce for the native Google / Apple sheet; see nativeSignIn.
    const limit = await checkLimits([{ key: `oauth-nonce:ip:${clientFingerprint()}`, limit: 60, windowSeconds: 10 * 60 }])
    if (!limit.allowed) return json({ ok: false, message: authErrorMessage('too-many') ?? 'Too many attempts.' })
    const nonce = issueNativeNonce()
    return nonce ? json({ ok: true, nonce }) : json({ ok: false, message: authErrorMessage('unavailable') ?? 'Unavailable.' })
  }

  const form = new FormData()
  for (const key of ['name', 'email', 'phone', 'password', 'city'] as const) {
    if (typeof body[key] === 'string') form.set(key, body[key] as string)
  }

  if (body.mode === 'verify') {
    const result = await verifyEmailCode(String(body.email ?? ''), String(body.code ?? ''))
    if (!result.ok) {
      return json({ ok: false, needsNewCode: result.needsNewCode === true, message: result.message ?? 'That code is not right.' })
    }
    const user = await prisma.user.findUnique({
      where: { email: String(body.email ?? '').trim().toLowerCase() },
      select: { id: true, email: true, name: true },
    })
    if (user) {
      await recordAppEvent({
        userId: user.id,
        userEmail: user.email,
        type: 'account.verify',
        targetType: 'member',
        targetId: user.id,
        summary: `${user.name} confirmed their email in the app`,
      })
    }
    return json({ ok: true })
  }

  if (body.mode === 'resend') {
    return json(await resendVerification(String(body.email ?? '')))
  }

  // Forgotten password: the website's own reset, so the same code rules,
  // rate limits and replies apply in the app as on /forgot-password.
  if (body.mode === 'reset-request') {
    return json(await requestPasswordReset(String(body.email ?? '')))
  }

  if (body.mode === 'reset') {
    const email = String(body.email ?? '').trim().toLowerCase()
    const result = await resetPasswordWithCode(email, String(body.code ?? ''), String(body.password ?? ''))
    if (!result.ok) {
      return json({ ok: false, needsNewCode: result.needsNewCode === true, message: result.message ?? 'That code is not right.' })
    }
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true, name: true } })
    if (user) {
      await recordAppEvent({
        userId: user.id,
        userEmail: user.email,
        type: 'account.reset',
        targetType: 'member',
        targetId: user.id,
        summary: `${user.name} reset their password in the app`,
      })
    }
    // The password is changed either way; only the sign-in may not have stuck.
    const signedIn = result.redirectTo !== '/login'
    return json({ ok: true, signedIn, ...(signedIn ? {} : { message: result.message }) })
  }

  if (body.mode === 'signup') {
    const result = await registerUser(form)
    if (!result.ok) return json({ ok: false, message: result.message ?? 'Could not create the account.' })
    const email = result.verifyEmail ?? String(body.email ?? '').trim().toLowerCase()
    const user = await prisma.user.update({
      where: { email },
      data: { signupSource: 'app', lastAppActiveAt: new Date() },
      select: { id: true, email: true, name: true },
    })
    await recordAppEvent({
      userId: user.id,
      userEmail: user.email,
      type: 'account.signup',
      targetType: 'member',
      targetId: user.id,
      summary: `${user.name} created an account in the app`,
    })
    // No session yet: the account is inactive until the emailed code is entered.
    return json({ ok: true, verifyEmail: user.email, emailSent: result.emailSent === true, message: result.message })
  }

  // Anything else used to fall through to sign-in, so a request the server
  // does not know (an app asking for a reset before this existed) answered
  // "Enter your email and password." Now it says what happened.
  if (body.mode !== 'signin') {
    return json({ ok: false, message: 'Unknown request.' }, 400)
  }

  const result = await signIn(form)
  if (!result.ok) {
    return json({
      ok: false,
      unverified: result.unverified === true,
      emailSent: result.emailSent === true,
      // Signing in by phone: where the confirmation code went.
      email: result.email,
      message: result.message ?? 'Email, phone number or password is incorrect.',
    })
  }

  // What was typed may be the email or the phone number; find the account the same way signIn did.
  const typed = String(body.email ?? '').trim()
  const phone = looksLikeEmail(typed) ? null : normalizePhone(typed)
  const user = await prisma.user.findUnique({
    where: phone ? { phone: phone.ok ? phone.value : '' } : { email: typed.toLowerCase() },
    select: { id: true, email: true, name: true },
  })
  if (user) {
    await recordAppEvent({
      userId: user.id,
      userEmail: user.email,
      type: 'account.signin',
      targetType: 'member',
      targetId: user.id,
      summary: `${user.name} signed in on the app`,
    })
  }
  // A temporary password from an operator has to be replaced first, and that
  // screen is on the website.
  const mustChange = result.redirectTo?.includes('changePassword') ?? false
  return json({ ok: true, mustChangePassword: mustChange })
}

/** Signs this device out. */
export function DELETE(request: Request) {
  return selfLoggedRoute(() => handleDelete(request))
}

async function handleDelete(request: Request) {
  if (!sameOrigin(request)) return FORBIDDEN()
  const userId = await getSessionUserId()
  if (userId) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, name: true } })
    await recordAppEvent({
      userId,
      userEmail: user?.email,
      type: 'account.signout',
      targetType: 'member',
      targetId: userId,
      summary: `${user?.name ?? 'A member'} signed out of the app`,
    })
  }
  await signOut()
  return json({ ok: true })
}
