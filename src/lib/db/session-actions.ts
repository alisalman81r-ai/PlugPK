// src/lib/db/session-actions.ts
'use server'

import { randomUUID } from 'node:crypto'

import { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'

import { hashPassword, verifyPassword } from '@/lib/passwords'
import { looksLikeEmail, normalizePhone } from '@/lib/phone'
import { safeRedirect } from '@/lib/safe-redirect'
import { getUserAuthConfigError } from '@/lib/user-auth'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

import { prisma } from './client'
import { sendVerificationCode } from './email-verification'
import { phoneTakenByOther } from './phone-verification'
import { checkLimits, clientFingerprint, keyPart, retryMessage } from './rate-limit'
import { clearSession, getSessionUserId, revokeSessions, startSession } from './session'
import { recordSiteEvent } from './site-events'

/*
  Every export below is a public POST endpoint — that is what 'use server'
  means. Nothing here takes a user id from the caller: identity always comes
  from the verified session cookie (session.ts).
*/

export interface SessionResult {
  ok: boolean
  message?: string
  /**
   * Where the caller should send them next. The server decides, because
   * whether an account may use the operator portal is a fact about its row.
   */
  redirectTo?: string
  /** The password was right but the email is not confirmed yet. */
  unverified?: boolean
  /** With `unverified`: whether a code is in the inbox (sent now, or within the last minute). */
  emailSent?: boolean
  /** With `unverified`: the account's email, which the code went to (the person may have typed a phone number). */
  email?: string
}

export interface CurrentUser {
  id: string
  name: string
  email: string
}

/** Sign-in attempts allowed per window, per email or phone, and per IP. */
function signInLimits(identifier: string) {
  return [
    { key: `signin:email:${keyPart(identifier)}`, limit: 8, windowSeconds: 15 * 60 },
    { key: `signin:ip:${clientFingerprint()}`, limit: 30, windowSeconds: 15 * 60 },
  ]
}

/**
 * Signs someone in and issues the session cookie.
 *
 * The `email` field takes either the email or the phone number on the
 * account; the password is the same for both. The failure message is
 * identical whether the account is unknown or the password is wrong, so this
 * cannot be used to test which addresses or numbers hold accounts. Attempts
 * are rate limited per identifier and per IP before any password is hashed,
 * which also stops the endpoint being used to burn CPU.
 */
export async function signIn(form: FormData): Promise<SessionResult> {
  const typed = String(form.get('email') ?? '').trim()
  const password = String(form.get('password') ?? '')
  const WRONG = { ok: false as const, message: 'Email, phone number or password is incorrect.' }

  if (!typed || !password) {
    return { ok: false, message: 'Enter your email or phone number, and your password.' }
  }
  if (typed.length > 254 || password.length > 200) return WRONG

  // An email is matched as typed (lower-cased); a phone number in whatever
  // form it was typed is first turned into the stored +92… form.
  let where: { email: string } | { phone: string }
  if (looksLikeEmail(typed)) {
    where = { email: typed.toLowerCase() }
  } else {
    const phone = normalizePhone(typed)
    if (!phone.ok) return { ok: false, message: 'Enter a valid email address or phone number.' }
    where = { phone: phone.value }
  }
  const identifier = 'email' in where ? where.email : where.phone

  const limit = await checkLimits(signInLimits(identifier))
  if (!limit.allowed) {
    return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many sign-in attempts') }
  }

  const user = await prisma.user.findUnique({ where })

  if (!user) return WRONG
  // An account made with Google or Apple has no password until it sets one.
  // Saying so does reveal that the address is registered, but sign-up already
  // does ("An account already exists"), and a plain "wrong password" would
  // leave these people retrying a password they never had.
  if (!user.passwordHash) {
    return { ok: false, message: 'This account has no password yet. Sign in with Google or Apple — whichever you used to create it.' }
  }
  if (!(await verifyPassword(password, user.passwordHash))) return WRONG

  // Said only after the password matched, so it reveals nothing to a guesser.
  // A fresh code goes out now — the one from sign-up has likely expired — unless
  // one was sent in the last minute, which is then still the one to use.
  if (!user.emailVerifiedAt) {
    const sent = await sendVerificationCode(user)
    const delivered = sent.ok || sent.reason === 'cooldown'
    return {
      ok: false,
      unverified: true,
      emailSent: delivered,
      email: user.email,
      message: delivered
        ? 'Confirm your email first: enter the 6-digit code we just emailed you.'
        : 'Confirm your email first. We could not send the code just now — tap "Send a new code".',
    }
  }

  if (!(await startSession(user.id))) {
    console.error('[auth] could not start a session:', getUserAuthConfigError())
    return { ok: false, message: 'Signing in is unavailable right now. Please try again later.' }
  }

  revalidatePath('/business/dashboard')
  await recordSiteEvent({
    userId: user.id,
    type: 'account.signin',
    targetType: 'member',
    targetId: user.id,
    summary: (who) => `${who} signed in`,
  })

  // A temporary password from an operator has to be replaced before anything else.
  if (user.mustChangePassword) {
    return { ok: true, redirectTo: '/dashboard/settings?changePassword=1' }
  }
  if (user.isAdmin) return { ok: true, redirectTo: '/admin' }
  return { ok: true }
}

/** Ends this browser's session. */
export async function signOut(): Promise<SessionResult> {
  clearSession()
  return { ok: true }
}

/** Ends every session the account has open, on every device. */
export async function signOutEverywhere(): Promise<SessionResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'You are already signed out.' }
  await revokeSessions(userId)
  clearSession()
  return { ok: true }
}

/**
 * The signed-in user, or null. The row is re-read every time, so a deleted
 * account stops working immediately.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const userId = await getSessionUserId()
  if (!userId) return null

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true },
  })

  return user ?? null
}

/** The signed-in user's own details, for their dashboard. */
export interface CurrentProfile {
  id: string
  name: string
  email: string
  /** E.164, confirmed on WhatsApp; signs in with the same password. Null until confirmed. */
  phone: string | null
  /** A number added but not yet confirmed with its WhatsApp code. */
  pendingPhone: string | null
  /** Whether numbers can be added and confirmed on this deployment (WhatsApp set up). */
  phoneEnabled: boolean
  /** False for an account made with Google or Apple that has not chosen one. */
  hasPassword: boolean
  city: string | null
  vehicle: string | null
  avatar: string | null
  /**
   * A display hint so the header can point an operator at the portal.
   * admin-access.ts is what authorises anything.
   */
  isAdmin: boolean
  /** True after an operator issued a temporary password. */
  mustChangePassword: boolean
  createdAt: string
}

/** Whether the signed-in account may use the operator portal. */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const userId = await getSessionUserId()
  if (!userId) return false

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  })

  return user?.isAdmin === true
}

/** Whether a current user session exists at all. */
export async function hasUserSession(): Promise<boolean> {
  return (await getSessionUserId()) !== null
}

export async function getCurrentProfile(): Promise<CurrentProfile | null> {
  const userId = await getSessionUserId()
  if (!userId) return null

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      pendingPhone: true,
      passwordHash: true,
      isAdmin: true,
      mustChangePassword: true,
      city: true,
      vehicle: true,
      avatar: true,
      createdAt: true,
    },
  })
  if (!user) return null

  const { passwordHash, ...rest } = user
  return {
    ...rest,
    hasPassword: !!passwordHash,
    phoneEnabled: isWhatsAppConfigured(),
    createdAt: user.createdAt.toISOString(),
  }
}

/** Saves the vehicle chosen during onboarding. */
export async function saveMyVehicle(vehicle: string): Promise<SessionResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to save your vehicle.' }

  const value = String(vehicle ?? '').trim()
  if (value.length > 120) return { ok: false, message: 'That vehicle name is too long.' }

  await prisma.user.update({
    where: { id: userId },
    data: { vehicle: value || null },
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/vehicles')
  revalidatePath('/dashboard/settings')
  return { ok: true }
}

/** Updates the name and city on the signed-in account. */
export async function updateMyProfile(form: FormData): Promise<SessionResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to edit your profile.' }

  const name = String(form.get('name') ?? '').trim()
  const city = String(form.get('city') ?? '').trim()
  if (!name) return { ok: false, message: 'Enter your name.' }
  if (name.length > 80) return { ok: false, message: 'Name must be 80 characters or fewer.' }
  if (city.length > 80) return { ok: false, message: 'City must be 80 characters or fewer.' }

  // The phone number signs in with the same password as the email, once it is
  // confirmed on WhatsApp. Sent only by forms that show it. An empty value
  // removes it (the email still works); a new number is kept as pending and
  // the caller is sent to /verify-phone (verifyPhone below).
  let phoneData: Prisma.UserUpdateInput = {}
  let verifyPhone = false
  if (form.has('phone')) {
    const raw = String(form.get('phone') ?? '').trim()
    const current = await prisma.user.findUnique({ where: { id: userId }, select: { phone: true, pendingPhone: true } })
    if (!raw) {
      phoneData = { phone: null, pendingPhone: null, phoneVerifiedAt: null }
    } else {
      const checked = normalizePhone(raw)
      if (!checked.ok) return { ok: false, message: checked.message }
      if (checked.value === current?.phone) {
        // Typed back the confirmed number: drop any other number left pending.
        phoneData = { pendingPhone: null }
      } else {
        if (!isWhatsAppConfigured()) {
          return { ok: false, message: 'Adding a phone number is unavailable right now. Please try again later.' }
        }
        if (await phoneTakenByOther(checked.value, userId)) {
          return { ok: false, message: 'Another account already uses that phone number.' }
        }
        // The confirmed number (if any) keeps working until the new one is confirmed.
        phoneData = { pendingPhone: checked.value }
        verifyPhone = true
      }
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      name,
      city: city || null,
      ...phoneData,
      // The vehicle follows the primary car in the garage (garage-actions.ts).
      // The email is deliberately not editable: it is the sign-in identifier.
    },
  })

  revalidatePath('/dashboard')
  if (!verifyPhone) return { ok: true }
  const back = safeRedirect(form.get('returnTo'), '/dashboard/settings')
  return { ok: true, redirectTo: `/verify-phone?next=${encodeURIComponent(back)}` }
}

/**
 * Changes the password, or sets a first one.
 *
 * The current one is required even though the session proves who this is, so
 * a borrowed, unlocked browser cannot lock the real owner out. Every other
 * session the account has open is ended; this browser gets a fresh cookie.
 *
 * An account made with Google or Apple has no password to give, so it sets
 * its first one directly.
 */
export async function changeMyPassword(
  currentPassword: string,
  newPassword: string,
): Promise<SessionResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to change your password.' }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return { ok: false, message: 'New password must be at least 8 characters.' }
  }
  if (newPassword.length > 200) {
    return { ok: false, message: 'New password must be 200 characters or fewer.' }
  }

  const limit = await checkLimits([
    { key: `pwchange:user:${userId}`, limit: 10, windowSeconds: 60 * 60 },
  ])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds) }

  const user = await prisma.user.findUnique({ where: { id: userId } })
  if (!user) return { ok: false, message: 'That account no longer exists.' }

  if (user.passwordHash) {
    if (!(await verifyPassword(String(currentPassword ?? ''), user.passwordHash))) {
      return { ok: false, message: 'Your current password is not correct.' }
    }
    if (await verifyPassword(newPassword, user.passwordHash)) {
      return { ok: false, message: 'Choose a password different from your current one.' }
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      mustChangePassword: false,
      sessionVersion: { increment: 1 },
    },
  })
  await startSession(userId)

  revalidatePath('/dashboard/settings')
  return { ok: true }
}

// ─── Saved listings ─────────────────────────────────────

/**
 * Adds or removes a bookmark, returning whether it is now saved.
 *
 * deleteMany, then createMany with skipDuplicates, rather than read-then-write,
 * so a double click can neither crash on the unique constraint nor leave two
 * rows.
 */
export async function toggleSavedStation(
  listingId: string,
): Promise<{ ok: boolean; saved: boolean; message?: string }> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, saved: false, message: 'Sign in to save a listing.' }
  if (typeof listingId !== 'string' || !listingId || listingId.length > 100) {
    return { ok: false, saved: false, message: 'That listing could not be found.' }
  }

  const removed = await prisma.savedStation.deleteMany({ where: { userId, listingId } })
  if (removed.count > 0) {
    revalidatePath('/dashboard/saved')
    await recordSiteEvent({
      userId,
      type: 'station.unsave',
      targetType: 'station',
      targetId: listingId,
      summary: (who) => `${who} unsaved a station`,
    })
    return { ok: true, saved: false }
  }

  const count = await prisma.savedStation.count({ where: { userId } })
  if (count >= 200) {
    return { ok: false, saved: false, message: 'You can save up to 200 listings.' }
  }

  await prisma.savedStation.createMany({
    data: [{ id: randomUUID(), userId, listingId }],
    skipDuplicates: true,
  })
  revalidatePath('/dashboard/saved')
  await recordSiteEvent({
    userId,
    type: 'station.save',
    targetType: 'station',
    targetId: listingId,
    summary: (who) => `${who} saved a station`,
  })
  return { ok: true, saved: true }
}

/**
 * Whether anyone is signed in, and which listings they have saved — in one
 * call, so every Save button on a page can share it.
 */
export async function getMySavedStationIds(): Promise<{ signedIn: boolean; ids: string[] }> {
  const userId = await getSessionUserId()
  if (!userId) return { signedIn: false, ids: [] }
  const rows = await prisma.savedStation.findMany({ where: { userId }, select: { listingId: true } })
  return { signedIn: true, ids: rows.map((row) => row.listingId) }
}

/** Whether the signed-in visitor has this listing saved. False when signed out. */
export async function isStationSaved(listingId: string): Promise<boolean> {
  const userId = await getSessionUserId()
  if (!userId) return false

  const row = await prisma.savedStation.findUnique({
    where: { userId_listingId: { userId, listingId } },
  })
  return row !== null
}
