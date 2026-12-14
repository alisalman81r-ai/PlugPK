// src/app/admin/(protected)/members/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { MemberCreateForm } from '@/components/admin/MemberCreateForm'
import { requireAdminPage } from '@/lib/db/admin-access'

export const dynamic = 'force-dynamic'

/** Members → Add account: a driver, or a partner with a listing next. */
export default async function NewMemberPage() {
  await requireAdminPage()
  return (
    <>
      <AdminHeader
        title="Add account"
        backHref="/admin/members"
        description="For someone who has not signed up themselves: a partner the team is setting up, or the sign-in given to an app store's reviewers. The email counts as confirmed and no email is sent."
      />
      <MemberCreateForm />
    </>
  )
}
