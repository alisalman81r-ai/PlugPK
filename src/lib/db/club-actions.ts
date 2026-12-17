// src/lib/db/club-actions.ts
'use server'

import { revalidatePath } from 'next/cache'

import { PAKISTAN_CITIES } from '@/lib/constants'
import { checkText } from '@/lib/validate'

import { assertAdmin, type AdminActor } from './admin-access'
import { logAdminAction } from './audit'
import { prisma } from './client'

/**
 * Admin writes to the EV clubs shown under Community → Clubs.
 *
 * Every action checks the admin session itself: a layout guard protects pages,
 * not server actions.
 *
 * The member count is not on the form. `memberCount` is the club's starting
 * figure and real joins are added to it on read, so typing a number here would
 * put a membership on the public page that nobody holds.
 */

export interface ClubActionResult {
  ok: boolean
  message?: string
  id?: string
}

const DENIED: ClubActionResult = { ok: false, message: 'Your Super Admin session has expired. Sign in again and retry.' }

async function requireAdmin(): Promise<AdminActor | null> {
  try {
    return await assertAdmin()
  } catch {
    return null
  }
}

function revalidateClub(id?: string) {
  revalidatePath('/community')
  revalidatePath('/community/clubs')
  if (id) revalidatePath(`/community/clubs/${id}`)
  revalidatePath('/admin/clubs')
  if (id) revalidatePath(`/admin/clubs/${id}`)
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

export async function saveClub(id: string | null, form: FormData): Promise<ClubActionResult> {
  const admin = await requireAdmin()
  if (!admin) return DENIED

  const name = checkText(form.get('name'), 'a name', { max: 120, required: true })
  if (!name.ok) return name
  const city = checkText(form.get('city'), 'a city', { max: 80, required: true })
  if (!city.ok) return city
  if (!(PAKISTAN_CITIES as readonly string[]).includes(city.value)) return { ok: false, message: 'Choose a city from the list.' }
  const description = checkText(form.get('description'), 'a description', { max: 1000, required: true })
  if (!description.ok) return description

  const data = { name: name.value, city: city.value, description: description.value }

  try {
    if (id) {
      await prisma.club.update({ where: { id }, data })
      revalidateClub(id)
      await logAdminAction(admin, 'club.update', 'club', id, `${data.name}, ${data.city}`)
      return { ok: true, message: 'Saved.', id }
    }

    // The id is the public URL (/community/clubs/<id>), so it is readable.
    const base = `club-${slugify(data.name) || 'new'}`
    let newId = base
    for (let n = 2; await prisma.club.findUnique({ where: { id: newId }, select: { id: true } }); n++) newId = `${base}-${n}`

    await prisma.club.create({ data: { ...data, id: newId, memberCount: 0 } })
    revalidateClub(newId)
    await logAdminAction(admin, 'club.create', 'club', newId, `${data.name}, ${data.city}`)
    return { ok: true, message: 'Club created.', id: newId }
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2025') return { ok: false, message: 'That club no longer exists.' }
    console.error('[admin] saveClub failed', error)
    return { ok: false, message: 'Something went wrong saving that. Nothing was changed; try again.' }
  }
}

export async function deleteClub(id: string): Promise<ClubActionResult> {
  const admin = await requireAdmin()
  if (!admin) return DENIED

  try {
    const club = await prisma.club.findUnique({ where: { id }, select: { name: true } })
    if (!club) return { ok: false, message: 'That club no longer exists.' }

    // A paid membership points at the club by id, and the database cannot
    // cascade it. Deleting the club would leave someone's payment pointing at
    // nothing, so it is refused.
    const memberships = await prisma.membership.count({ where: { scope: 'club', scopeId: id } })
    if (memberships > 0) {
      return {
        ok: false,
        message: `${club.name} has ${memberships} membership${memberships === 1 ? '' : 's'} on record, so it cannot be deleted. Edit it instead.`,
      }
    }

    // Joins (ClubMember) go with it through the schema's cascade.
    await prisma.club.delete({ where: { id } })
    revalidateClub(id)
    await logAdminAction(admin, 'club.delete', 'club', id, club.name)
    return { ok: true, message: `${club.name} deleted.` }
  } catch (error) {
    if ((error as { code?: string })?.code === 'P2025') return { ok: false, message: 'That club no longer exists.' }
    console.error('[admin] deleteClub failed', error)
    return { ok: false, message: 'Something went wrong. Nothing was deleted; try again.' }
  }
}
