// src/app/admin/(protected)/stations/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { StationForm } from '@/components/admin/StationForm'
import { saveStation } from '@/lib/db/actions'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

export default async function NewStationPage() {
  await requireAdminPage()
  async function create(form: FormData) {
    'use server'
    return saveStation(null, form)
  }

  return (
    <>
      <AdminHeader
        title="Add station"
        backHref="/admin/stations"
        description="Appears on the map and in the route planner as soon as it is saved."
      />
      <StationForm action={create} />
    </>
  )
}
