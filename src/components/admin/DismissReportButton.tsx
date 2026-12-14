// src/components/admin/DismissReportButton.tsx
'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { dismissCommunityReports } from '@/lib/db/actions'

import { AdmIcon } from './admin-icons'
import { useAdminToast } from './AdminToast'
import { runAction } from './run-action'

/**
 * Keeps a reported post or reply and closes its open reports. No confirmation:
 * nothing is deleted, and the content stays exactly as it is.
 */
export function DismissReportButton({
  targetType,
  targetId,
  label = 'Keep it, dismiss',
}: {
  targetType: 'post' | 'comment'
  targetId: string
  label?: string
}) {
  const router = useRouter()
  const toast = useAdminToast()
  const [isPending, startTransition] = React.useTransition()

  const dismiss = () =>
    startTransition(async () => {
      const result = await runAction(() => dismissCommunityReports(targetType, targetId))
      if (!result.ok) {
        toast.error(result.message ?? 'Could not dismiss that report.')
        router.refresh()
        return
      }
      toast.success(result.message ?? 'Report dismissed.')
      router.refresh()
    })

  return (
    <button type="button" onClick={dismiss} disabled={isPending} className="btn btn--line btn--sm">
      {isPending ? <AdmIcon name="loader" className="spin" /> : null}
      {label}
    </button>
  )
}
