// src/app/admin/(protected)/clubs/[id]/page.tsx
import { notFound } from 'next/navigation'

import { ActivityPanel } from '@/components/admin/ActivityPanel'
import { AdminHeader } from '@/components/admin/AdminHeader'
import { ClubForm } from '@/components/admin/ClubForm'
import { FORM_COL } from '@/components/admin/network-kit'
import { requireAdminPage } from '@/lib/db/admin-access'
import { saveClub } from '@/lib/db/club-actions'
import { prisma } from '@/lib/db/client'

export const dynamic = 'force-dynamic'

export default async function EditClubPage({ params }: { params: { id: string } }) {
  await requireAdminPage()
  const club = await prisma.club.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, city: true, description: true, _count: { select: { members: true } } },
  })
  if (!club) notFound()

  async function update(form: FormData) {
    'use server'
    return saveClub(params.id, form)
  }

  return (
    <>
      <AdminHeader
        title={club.name}
        backHref="/admin/clubs"
        description={`${club._count.members} member${club._count.members === 1 ? '' : 's'} joined on the site · public page /community/clubs/${club.id}`}
      />
      <div className="grid gap-3.5">
        <ClubForm club={club} action={update} />
        <div className={FORM_COL}>
          <ActivityPanel targetType="club" targetId={club.id} />
        </div>
      </div>
    </>
  )
}
