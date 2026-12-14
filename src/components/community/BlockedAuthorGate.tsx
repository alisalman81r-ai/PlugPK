// src/components/community/BlockedAuthorGate.tsx
'use client'

import * as React from 'react'

import { btnClass } from '@/components/v2/ui'
import { changeBlock, useBlockedMembers } from '@/hooks/useBlockedMembers'
import { useCurrentUser } from '@/hooks/useCurrentUser'

/**
 * A post by a member the reader blocked: hidden behind a note, with the choice
 * to show it once or to unblock. Decided in the browser after render, so the
 * post page stays one cached page for everybody.
 */
export function BlockedAuthorGate({
  authorId,
  authorName,
  children,
}: {
  authorId: string
  authorName: string
  children: React.ReactNode
}) {
  const { user } = useCurrentUser()
  const blocked = useBlockedMembers(Boolean(user))
  const [shown, setShown] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  if (shown || !blocked.ids.has(authorId)) return <>{children}</>

  const unblock = async () => {
    setPending(true)
    setError(null)
    try {
      const result = await changeBlock({ id: authorId, name: authorName }, false)
      if (!result.ok) setError(result.message)
    } catch {
      setError('Could not unblock this member. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="rounded-[18px] bg-chalk px-5 py-6 text-[15px] text-muted">
      <p className="m-0">You blocked {authorName}, so this post is hidden.</p>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-[#B42E05]">
          {error}
        </p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setShown(true)} className={btnClass('ghost', 'sm')}>
          Show it anyway
        </button>
        <button type="button" disabled={pending} onClick={() => void unblock()} className={btnClass('ghost', 'sm')}>
          Unblock {authorName}
        </button>
      </div>
    </div>
  )
}
