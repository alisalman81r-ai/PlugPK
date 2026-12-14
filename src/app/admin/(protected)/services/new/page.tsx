// src/app/admin/(protected)/services/new/page.tsx
import { AdminHeader } from '@/components/admin/AdminHeader'
import { ServiceForm } from '@/components/admin/ServiceForm'
import { saveService } from '@/lib/db/actions'
import { requireAdminPage } from '@/lib/db/admin-access'
import { prisma } from '@/lib/db/client'

export const dynamic = 'force-dynamic'

/**
 * `?owner=<user id>`: the service is added for that account, which then
 * manages it under Services in the partner portal (Members → Add account →
 * Partner, or "Add service listing" on a member's page). Without it, the
 * service has no owner, as before. Mirrors businesses/new for chargers.
 */
export default async function NewServicePage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>
}) {
  await requireAdminPage()
  async function create(form: FormData) {
    'use server'
    return saveService(null, form)
  }

  const ownerId = typeof searchParams.owner === 'string' ? searchParams.owner : ''
  const found = ownerId
    ? await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, name: true, email: true } })
    : null
  const owner = found && !found.email.endsWith('@deleted.invalid') ? found : null

  return (
    <>
      <AdminHeader
        title={owner ? `Add service listing for ${owner.name}` : 'Add service'}
        backHref={owner ? `/admin/members/${owner.id}` : '/admin/services'}
        description={
          owner
            ? `${owner.email} will own and manage this service in their partner portal.`
            : 'Approved services appear in the public directory as soon as they are saved.'
        }
      />
      <ServiceForm action={create} owner={owner ?? undefined} />
    </>
  )
}
