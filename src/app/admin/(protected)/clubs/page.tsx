// src/app/admin/(protected)/clubs/page.tsx
import Link from 'next/link'

import { AdminHeader } from '@/components/admin/AdminHeader'
import { DeleteButton } from '@/components/admin/DeleteButton'
import { ACT, AddLink, EmptyCard, Ico, SNAME, SSUB, T } from '@/components/admin/network-kit'
import { requireAdminPage } from '@/lib/db/admin-access'
import { deleteClub } from '@/lib/db/club-actions'
import { prisma } from '@/lib/db/client'

export const dynamic = 'force-dynamic'

/** The EV clubs listed under Community → Clubs: add, edit or remove one. */
export default async function AdminClubsPage() {
  await requireAdminPage()
  const clubs = await prisma.club.findMany({
    orderBy: [{ city: 'asc' }, { name: 'asc' }],
    select: { id: true, name: true, city: true, description: true, _count: { select: { members: true } } },
  })

  return (
    <>
      <AdminHeader
        title="Clubs"
        description={`${clubs.length} club${clubs.length === 1 ? '' : 's'} on the community's Clubs page.`}
        action={<AddLink href="/admin/clubs/new">Add club</AddLink>}
      />

      {clubs.length === 0 ? (
        <EmptyCard icon="inbox" title="No clubs yet" text="Add the first one and it appears on the community's Clubs page." />
      ) : (
        <div className={T.wrap}>
          <table className={T.table}>
            <thead className={T.thead}>
              <tr>
                <th scope="col" className={T.th}>Club</th>
                <th scope="col" className={T.th}>City</th>
                <th scope="col" className={T.th}>Joined here</th>
                <th scope="col" className={T.th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className={T.tbody}>
              {clubs.map((club) => (
                <tr key={club.id} className={T.tr}>
                  <td className={`${T.td} ${T.lead}`}>
                    <Link href={`/admin/clubs/${club.id}`} className={SNAME}>
                      {club.name}
                    </Link>
                    <p className={`${SSUB} m-0 max-w-[460px] truncate font-sans`}>{club.description}</p>
                  </td>
                  <td className={T.td} data-label="City">
                    {club.city}
                  </td>
                  <td className={`${T.td} font-mono`} data-label="Joined here">
                    {club._count.members}
                  </td>
                  <td className={`${T.td} ${T.acts}`}>
                    <div className="flex items-center justify-end gap-1">
                      <Link href={`/admin/clubs/${club.id}`} className={ACT} aria-label={`Edit ${club.name}`}>
                        <Ico name="pen" />
                      </Link>
                      <DeleteButton
                        action={deleteClub.bind(null, club.id)}
                        label={club.name}
                        consequence={club._count.members > 0 ? `its ${club._count.members} member join${club._count.members === 1 ? '' : 's'}` : undefined}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
