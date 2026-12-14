// src/lib/db/team-actions.ts
'use server'

import { randomBytes, randomUUID } from 'node:crypto'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'

import { escapeHtml, sendEmail } from '@/lib/email'
import { SITE_CONFIG } from '@/lib/constants'
import { cleanPermissions, describePermissions, type TeamPermission } from '@/lib/team-permissions'
import { checkEmail, checkText } from '@/lib/validate'

import { prisma } from './client'
import { logActivity, type PortalActor } from './portal-access'
import { checkLimits, retryMessage } from './rate-limit'
import { getSessionUserId } from './session'
import { hashInvite, inviteExpired, INVITE_DAYS } from './team-queries'

/**
 * The owner's team: inviting operators, changing what they may do, removing
 * them; and the operator's side — accepting an invite, leaving a team.
 *
 * Every export is a POST endpoint, so each one re-reads the session and checks
 * on the server that the account is the owner (or, to accept, the person
 * invited). Nothing here trusts an owner id, a listing id or a permission from
 * the browser without checking it against the database.
 */

export interface TeamResult {
  ok: boolean
  message?: string
  /** The invite link, shown to the owner so it can be shared if email fails. */
  link?: string
  /** Whether the invite email was handed to the mail provider. */
  emailed?: boolean
}

export interface OperatorInput {
  name: string
  email?: string
  permissions: TeamPermission[]
  allListings: boolean
  listingIds: string[]
}

/** More than enough for any one owner; a guard against a runaway script. */
const MAX_TEAM = 25

async function loadOwner() {
  const userId = await getSessionUserId()
  if (!userId) return null
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, businesses: { select: { id: true, businessName: true } } },
  })
  if (!user || user.businesses.length === 0) return null
  return user
}

type Owner = NonNullable<Awaited<ReturnType<typeof loadOwner>>>

const ownerActor = (owner: Owner): PortalActor => ({ id: owner.id, name: owner.name, role: 'owner' })

/** Name, grant and scope, checked against what the owner actually owns. */
function checkGrant(owner: Owner, input: OperatorInput) {
  const name = checkText(input?.name, 'their name', { max: 80, required: true })
  if (!name.ok) return name
  const permissions = cleanPermissions(input?.permissions)
  if (permissions.length === 0) return { ok: false as const, message: 'Tick at least one thing they can do.' }

  const allListings = input?.allListings === true
  const mine = new Set(owner.businesses.map((row) => row.id))
  const listingIds = allListings
    ? []
    : [...new Set(Array.isArray(input?.listingIds) ? input.listingIds.filter((id) => typeof id === 'string') : [])]
  if (!allListings) {
    if (listingIds.length === 0) return { ok: false as const, message: 'Choose at least one station for them.' }
    if (listingIds.some((id) => !mine.has(id))) {
      return { ok: false as const, message: 'You can only give access to your own stations. Reload the page.' }
    }
  }
  return { ok: true as const, value: { name: name.value, permissions, allListings, listingIds } }
}

/** The stations a grant covers, for the activity log. */
function scopeOf(owner: Owner, allListings: boolean, listingIds: string[]): string[] {
  return allListings ? owner.businesses.map((row) => row.id) : listingIds
}

function scopeWords(owner: Owner, allListings: boolean, listingIds: string[]): string {
  if (allListings) return 'all your stations'
  const names = owner.businesses.filter((row) => listingIds.includes(row.id)).map((row) => row.businessName)
  return names.length <= 2 ? names.join(' and ') : `${names.length} stations`
}

/** This site's address as the owner is using it, so a link made in testing points at testing. */
function siteOrigin(): string {
  const h = headers()
  const host = h.get('x-forwarded-host') ?? h.get('host')
  if (!host) return SITE_CONFIG.url.replace(/\/$/, '')
  const proto = h.get('x-forwarded-proto') ?? (host.startsWith('localhost') || host.startsWith('127.') ? 'http' : 'https')
  return `${proto}://${host}`
}

/** A fresh invite token: the link carries it, the database keeps only its hash. */
function newToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashInvite(token) }
}

async function sendInvite(owner: Owner, to: { name: string; email: string }, link: string, permissions: TeamPermission[], scope: string) {
  const what = describePermissions(permissions)
  const text = [
    `Hi ${to.name},`,
    '',
    `${owner.name} has invited you to help run ${scope} on plugpk as an operator.`,
    `You will be able to manage: ${what}.`,
    '',
    `Accept the invite: ${link}`,
    '',
    `Sign in, or create a plugpk account, with this email address (${to.email}) to accept. The link works for ${INVITE_DAYS} days.`,
    'If you were not expecting this, you can ignore this email.',
  ].join('\n')
  const html = `
    <p>Hi ${escapeHtml(to.name)},</p>
    <p><b>${escapeHtml(owner.name)}</b> has invited you to help run ${escapeHtml(scope)} on plugpk as an operator.</p>
    <p>You will be able to manage: ${escapeHtml(what)}.</p>
    <p><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#0B0C0E;color:#D4FF3A;font-weight:600;text-decoration:none">Accept the invite</a></p>
    <p style="color:#5B5F66;font-size:13px">Sign in, or create a plugpk account, with this email address (${escapeHtml(to.email)}) to accept. The link works for ${INVITE_DAYS} days. If you were not expecting this, you can ignore this email.</p>`
  const sent = await sendEmail({ to: to.email, subject: `${owner.name} invited you to operate on plugpk`, text, html })
  return sent.ok
}

function refreshTeam(): void {
  revalidatePath('/business/team')
  revalidatePath('/business/dashboard')
}

// ─── Owner ──────────────────────────────────────────────

export async function inviteOperator(input: OperatorInput): Promise<TeamResult> {
  const owner = await loadOwner()
  if (!owner) return { ok: false, message: 'Only a station owner can invite operators.' }

  const email = checkEmail(input?.email)
  if (!email.ok) return { ok: false, message: 'Enter the operator’s email address.' }
  if (email.value === owner.email.toLowerCase()) return { ok: false, message: 'That is your own email. You already run your stations.' }

  const grant = checkGrant(owner, input)
  if (!grant.ok) return grant

  const limit = await checkLimits([{ key: `team-invite:${owner.id}`, limit: 20, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many invites') }

  const [existing, size] = await Promise.all([
    prisma.businessTeamMember.findFirst({
      where: { ownerId: owner.id, email: email.value, status: { in: ['invited', 'active'] } },
      select: { status: true },
    }),
    prisma.businessTeamMember.count({ where: { ownerId: owner.id, status: { in: ['invited', 'active'] } } }),
  ])
  if (existing) {
    return {
      ok: false,
      message: existing.status === 'active' ? 'They are already on your team.' : 'They already have an invite. Send it again from their row.',
    }
  }
  if (size >= MAX_TEAM) return { ok: false, message: `A team can have up to ${MAX_TEAM} operators.` }

  const { token, hash } = newToken()
  const id = randomUUID()
  await prisma.businessTeamMember.create({
    data: {
      id,
      ownerId: owner.id,
      email: email.value,
      name: grant.value.name,
      status: 'invited',
      permissions: JSON.stringify(grant.value.permissions),
      allListings: grant.value.allListings,
      inviteHash: hash,
      inviteSentAt: new Date(),
      listings: { create: grant.value.listingIds.map((businessId) => ({ businessId })) },
    },
  })

  const link = `${siteOrigin()}/business/invite/${token}`
  const scope = scopeWords(owner, grant.value.allListings, grant.value.listingIds)
  const emailed = await sendInvite(owner, { name: grant.value.name, email: email.value }, link, grant.value.permissions, scope)

  for (const businessId of scopeOf(owner, grant.value.allListings, grant.value.listingIds)) {
    await logActivity(businessId, ownerActor(owner), 'team.invite', `Invited ${grant.value.name} (${email.value}) as an operator`)
  }
  refreshTeam()
  return { ok: true, link, emailed }
}

export async function updateOperator(memberId: string, input: OperatorInput): Promise<TeamResult> {
  const owner = await loadOwner()
  if (!owner) return { ok: false, message: 'Only a station owner can change operators.' }
  const member = await prisma.businessTeamMember.findFirst({
    where: { id: String(memberId ?? ''), ownerId: owner.id, status: { in: ['invited', 'active'] } },
    select: { id: true, name: true },
  })
  if (!member) return { ok: false, message: 'That operator is no longer on your team. Reload the page.' }

  const grant = checkGrant(owner, input)
  if (!grant.ok) return grant

  await prisma.$transaction([
    prisma.businessTeamListing.deleteMany({ where: { memberId: member.id } }),
    prisma.businessTeamMember.update({
      where: { id: member.id },
      data: {
        name: grant.value.name,
        permissions: JSON.stringify(grant.value.permissions),
        allListings: grant.value.allListings,
        listings: { create: grant.value.listingIds.map((businessId) => ({ businessId })) },
      },
    }),
  ])

  for (const businessId of scopeOf(owner, grant.value.allListings, grant.value.listingIds)) {
    await logActivity(
      businessId,
      ownerActor(owner),
      'team.update',
      `Changed ${grant.value.name}’s access: ${describePermissions(grant.value.permissions)}`,
    )
  }
  refreshTeam()
  return { ok: true }
}

/** Removing takes effect on the operator's next click: every check reads this row. */
export async function removeOperator(memberId: string): Promise<TeamResult> {
  const owner = await loadOwner()
  if (!owner) return { ok: false, message: 'Only a station owner can remove operators.' }
  const member = await prisma.businessTeamMember.findFirst({
    where: { id: String(memberId ?? ''), ownerId: owner.id, status: { in: ['invited', 'active'] } },
    select: { id: true, name: true, status: true, allListings: true, listings: { select: { businessId: true } } },
  })
  if (!member) return { ok: false, message: 'That operator is no longer on your team. Reload the page.' }

  await prisma.businessTeamMember.update({
    where: { id: member.id },
    data: { status: 'removed', removedAt: new Date(), inviteHash: null },
  })
  const scope = scopeOf(owner, member.allListings, member.listings.map((link) => link.businessId))
  for (const businessId of scope) {
    await logActivity(
      businessId,
      ownerActor(owner),
      member.status === 'invited' ? 'team.cancel' : 'team.remove',
      member.status === 'invited' ? `Cancelled ${member.name}’s invite` : `Removed ${member.name} from the team`,
    )
  }
  refreshTeam()
  return { ok: true }
}

/** A new link for an invite not yet accepted. The old link stops working. */
export async function renewInvite(memberId: string): Promise<TeamResult> {
  const owner = await loadOwner()
  if (!owner) return { ok: false, message: 'Only a station owner can send invites.' }
  const member = await prisma.businessTeamMember.findFirst({
    where: { id: String(memberId ?? ''), ownerId: owner.id, status: 'invited' },
    select: { id: true, name: true, email: true, permissions: true, allListings: true, listings: { select: { businessId: true } } },
  })
  if (!member) return { ok: false, message: 'That invite has been accepted or cancelled. Reload the page.' }

  const limit = await checkLimits([{ key: `team-invite:${owner.id}`, limit: 20, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many invites') }

  const { token, hash } = newToken()
  await prisma.businessTeamMember.update({ where: { id: member.id }, data: { inviteHash: hash, inviteSentAt: new Date() } })
  const link = `${siteOrigin()}/business/invite/${token}`
  const listingIds = member.listings.map((row) => row.businessId)
  const emailed = await sendInvite(
    owner,
    { name: member.name, email: member.email },
    link,
    cleanPermissions(member.permissions),
    scopeWords(owner, member.allListings, listingIds),
  )
  refreshTeam()
  return { ok: true, link, emailed }
}

// ─── Operator ───────────────────────────────────────────

/**
 * Accepts an invite as the signed-in account. The account's email must be the
 * one invited: a link forwarded to someone else must not let them in.
 */
export async function acceptInvite(token: string): Promise<TeamResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in to accept the invite.' }
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) {
    return { ok: false, message: 'This invite link is not valid.' }
  }

  const [user, member] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } }),
    prisma.businessTeamMember.findUnique({
      where: { inviteHash: hashInvite(token) },
      select: { id: true, ownerId: true, email: true, status: true, inviteSentAt: true, allListings: true, listings: { select: { businessId: true } } },
    }),
  ])
  if (!user) return { ok: false, message: 'Sign in to accept the invite.' }
  if (!member || member.status !== 'invited') return { ok: false, message: 'This invite has already been used or was cancelled.' }
  if (inviteExpired(member.inviteSentAt)) return { ok: false, message: 'This invite has expired. Ask the owner to send it again.' }
  if (member.ownerId === user.id) return { ok: false, message: 'This is an invite you sent. The operator needs to open it.' }
  if (user.email.toLowerCase() !== member.email.toLowerCase()) {
    return { ok: false, message: `This invite is for ${member.email}. Sign in with that account to accept it.` }
  }

  // Only the invite still in its invited state is claimed: two tabs accepting
  // at once cannot both succeed.
  const claimed = await prisma.businessTeamMember.updateMany({
    where: { id: member.id, status: 'invited', inviteHash: hashInvite(token) },
    data: { status: 'active', userId: user.id, acceptedAt: new Date(), inviteHash: null },
  })
  if (claimed.count !== 1) return { ok: false, message: 'This invite has already been used or was cancelled.' }

  const scope = member.allListings
    ? (await prisma.business.findMany({ where: { userId: member.ownerId }, select: { id: true } })).map((row) => row.id)
    : member.listings.map((row) => row.businessId)
  for (const businessId of scope) {
    await logActivity(businessId, { id: user.id, name: user.name, role: 'operator' }, 'team.join', `${user.name} accepted the invite and joined the team`)
  }
  revalidatePath('/business')
  return { ok: true }
}

/** An operator leaving a team they are on. */
export async function leaveTeam(ownerId: string): Promise<TeamResult> {
  const userId = await getSessionUserId()
  if (!userId) return { ok: false, message: 'Sign in again.' }
  const member = await prisma.businessTeamMember.findFirst({
    where: { userId, ownerId: String(ownerId ?? ''), status: 'active' },
    select: { id: true, allListings: true, ownerId: true, listings: { select: { businessId: true } }, user: { select: { name: true } } },
  })
  if (!member) return { ok: false, message: 'You are not on that team.' }
  await prisma.businessTeamMember.update({ where: { id: member.id }, data: { status: 'removed', removedAt: new Date() } })
  const scope = member.allListings
    ? (await prisma.business.findMany({ where: { userId: member.ownerId }, select: { id: true } })).map((row) => row.id)
    : member.listings.map((row) => row.businessId)
  const name = member.user?.name ?? 'An operator'
  for (const businessId of scope) {
    await logActivity(businessId, { id: userId, name, role: 'operator' }, 'team.leave', `${name} left the team`)
  }
  revalidatePath('/business')
  return { ok: true }
}
