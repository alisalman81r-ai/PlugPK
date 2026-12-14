// src/app/admin/(protected)/community/page.tsx
import { flattenParams, pick } from '@/components/admin/list-params'
import { countOpenCommunityReports, listCommunityPage, listCommunityReports, toPage, toQuery } from '@/lib/db/admin-queries'

import { CommunityView } from './community-view'
import { requireAdminPage } from '@/lib/db/admin-access'

/**
 * Moderating the community: posts, and the comments under them.
 *
 * deleteComment existed and nothing called it, so a bad comment could only be
 * removed by deleting the whole thread it sat in. Each post's comments now
 * open beneath it with their own delete.
 */

export const dynamic = 'force-dynamic'

export default async function AdminCommunityPage({
  searchParams,
}: {
  searchParams: Record<string, string | string[] | undefined>
}) {
  await requireAdminPage()
  const params = flattenParams(searchParams)
  const q = toQuery(params.q)
  const filter = pick(params.filter, ['all', 'unreviewed', 'reports'] as const, 'all')
  const page = toPage(params.page)

  // Members' reports of posts and replies (Reports), or the posts themselves.
  const [listing, reportCount, reports] = await Promise.all([
    listCommunityPage({ q, filter: filter === 'reports' ? 'all' : filter, page }),
    countOpenCommunityReports(),
    filter === 'reports' ? listCommunityReports() : Promise.resolve(null),
  ])

  return <CommunityView listing={listing} params={params} filter={filter} page={page} reportCount={reportCount} reports={reports} />
}
