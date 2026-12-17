// src/app/admin/(protected)/clubs/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { ClubForm } from '@/components/admin/ClubForm'
import { requireAdminPage } from '@/lib/db/admin-access'
import { saveClub } from '@/lib/db/club-actions'

export const dynamic = 'force-dynamic'

export default async function NewClubPage() {
  await requireAdminPage()
  async function create(form: FormData) {
    'use server'
    return saveClub(null, form)
  }

  return (
    <>
      <AdminHeader title="Add club" backHref="/admin/clubs" description="It appears on the community's Clubs page as soon as it is saved." />
      <ClubForm action={create} />
    </>
  )
}
