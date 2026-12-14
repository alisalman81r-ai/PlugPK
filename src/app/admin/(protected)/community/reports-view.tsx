// src/app/admin/(protected)/community/reports-view.tsx
import Link from 'next/link'

import { DeleteButton } from '@/components/admin/DeleteButton'
import { DismissReportButton } from '@/components/admin/DismissReportButton'
import { EmptyCard, Ico, k, plural, rise, s } from '@/components/admin/people/kit'
import { reportReasonLabel } from '@/lib/community-moderation'
import { deleteComment, deletePost } from '@/lib/db/actions'
import type { CommunityReportGroup } from '@/lib/db/admin-queries'
import { formatRelativeTime } from '@/lib/utils'

/**
 * Admin › Community › Reports: posts and replies members reported, oldest
 * first, each with every open report on it. Remove takes the content down
 * (deletePost / deleteComment, which close its reports); dismiss keeps it and
 * closes them. The app stores require reports to be acted on promptly.
 */
export function ReportsList({ reports }: { reports: CommunityReportGroup[] }) {
  if (reports.length === 0) {
    return <EmptyCard icon="okc" title="No open reports." text="When a member reports a post or a reply, it appears here." />
  }

  return (
    <div className={s.stack}>
      {reports.map((report, index) => {
        const r = rise(Math.min(index, 8))
        const noun = report.targetType === 'comment' ? 'reply' : 'post'
        // Only the two strings go into the bound action, not the whole row.
        const { targetType, targetId } = report
        const where = report.postTitle ? `“${report.postTitle}”` : 'a post that no longer exists'
        return (
          <article key={`${report.targetType}:${report.targetId}`} className={k('card', 'post2', r.className)} style={r.style}>
            <div style={{ minWidth: 0 }}>
              <h2>{report.targetType === 'comment' ? `Reported reply on ${where}` : `Reported post ${where}`}</h2>
              <p className={s.clamp}>{report.exists ? report.content : `This ${noun} has already been removed.`}</p>
              <div className={s.meta}>
                {report.authorId && report.authorName ? (
                  <span>
                    By <Link href={`/admin/members/${report.authorId}`}>{report.authorName}</Link>
                  </span>
                ) : null}
                {report.reasons.map((reason) => (
                  <span key={reason.reason} className={s.ctag} style={{ textTransform: 'none' }}>
                    {reportReasonLabel(reason.reason)}
                    {reason.count > 1 ? ` ×${reason.count}` : ''}
                  </span>
                ))}
                <span>
                  {plural(report.count, 'report')} · from {report.reporters.join(', ')}
                  {report.count > report.reporters.length ? ' and others' : ''}
                </span>
                <span suppressHydrationWarning>First reported {formatRelativeTime(report.firstReportedAt)}</span>
              </div>

              {/* Worded buttons in their own row: the icon column (.acts) is sized for icons. */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
                {report.exists ? (
                  <DeleteButton
                    variant="button"
                    verb="Remove"
                    label={report.targetType === 'comment' ? `the reply by ${report.authorName ?? 'this member'}` : `the post ${where}`}
                    consequence={report.targetType === 'post' ? 'its replies and likes' : undefined}
                    action={async () => {
                      'use server'
                      return targetType === 'comment' ? deleteComment(targetId) : deletePost(targetId)
                    }}
                  />
                ) : null}
                <DismissReportButton targetType={report.targetType} targetId={report.targetId} label={report.exists ? 'Keep it, dismiss' : 'Close report'} />
              </div>
            </div>

            <div className={s.acts}>
              {report.exists && report.postSlug ? (
                <Link
                  href={`/community/post/${report.postSlug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open the ${noun} on the live site`}
                >
                  <Ico n="ext" />
                </Link>
              ) : null}
            </div>
          </article>
        )
      })}
    </div>
  )
}
