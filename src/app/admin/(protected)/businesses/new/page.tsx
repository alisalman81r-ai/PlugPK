// src/app/admin/(protected)/businesses/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { BusinessForm } from '@/components/admin/BusinessForm'
import { saveBusiness } from '@/lib/db/business-actions'
import { requireAdminPage } from '@/lib/db/admin-access'
import { prisma } from '@/lib/db/client'

export const dynamic = 'force-dynamic'

/**
 * `?owner=<user id>`: the listing is added for that account, which then gets
 * the partner portal (Members → Add account → Partner, or "Add charger listing" on a
 * member's page). Without it, the listing has no owner, as before.
 */
export default async function NewBusinessPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>
}) {
  await requireAdminPage()
  async function create(form: FormData) {
    'use server'
    return saveBusiness(form)
  }

  const ownerId = typeof searchParams.owner === 'string' ? searchParams.owner : ''
  const found = ownerId
    ? await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, name: true, email: true } })
    : null
  const owner = found && !found.email.endsWith('@deleted.invalid') ? found : null

  return (
    <>
      <AdminHeader
        title={owner ? `Add listing for ${owner.name}` : 'Add business'}
        backHref={owner ? `/admin/members/${owner.id}` : '/admin/businesses'}
        description={
          owner
            ? `${owner.email} will own this listing and manage it in the partner portal. Set it to approved with coordinates and it appears on the map straight away; leave it pending to keep it off the map.`
            : 'Enter a business directly. Set it to approved with coordinates and it appears on the map straight away.'
        }
      />
      <BusinessForm action={create} owner={owner ?? undefined} />
    </>
  )
}
