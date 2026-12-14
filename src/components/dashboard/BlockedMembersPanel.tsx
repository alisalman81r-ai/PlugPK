// src/components/dashboard/BlockedMembersPanel.tsx
'use client'

import * as React from 'react'

import { Prohibit } from '@/components/ui/icons'
import { changeBlock, useBlockedMembers } from '@/hooks/useBlockedMembers'
import type { BlockedMember } from '@/lib/community-moderation'
import { cn } from '@/lib/utils'

import { ISpin } from './acct-icons'
import { abtn, ErrorNote, PANEL, PANEL_H2, PANEL_SUB } from './dash-ui'

/**
 * Account settings: the members this account blocked in the community, each
 * with Unblock. The same list the app shows (feed `blocked`).
 */
export function BlockedMembersPanel() {
  const blocked = useBlockedMembers(true)
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const unblock = async (member: BlockedMember) => {
    setPendingId(member.id)
    setError(null)
    try {
      const result = await changeBlock(member, false)
      if (!result.ok) setError(result.message)
    } catch {
      setError('Could not unblock. Try again.')
    } finally {
      setPendingId(null)
    }
  }

  return (
    <section id="blocked" className={PANEL}>
      <div className="flex items-start gap-[18px] max-[640px]:flex-col max-[640px]:gap-3">
        <Prohibit size={32} className="mt-0.5 shrink-0 text-ink" aria-hidden="true" />
        <div>
          <h2 className={PANEL_H2}>Blocked members</h2>
          <p className={PANEL_SUB}>
            You don’t see their posts or replies in the community, on the website or in the app. They are not told.
          </p>
        </div>
      </div>

      {error ? <ErrorNote className="mt-4">{error}</ErrorNote> : null}

      {!blocked.loaded ? (
        <p className="mt-6 text-[15px] text-muted">Loading…</p>
      ) : blocked.members.length === 0 ? (
        <p className="mt-6 text-[15px] text-muted">You haven’t blocked anyone.</p>
      ) : (
        <ul className="m-0 mt-6 grid list-none gap-2 p-0">
          {blocked.members.map((member) => (
            <li
              key={member.id}
              className={cn('flex items-center justify-between gap-3 rounded-[14px] border border-ink/10 bg-paper px-4 py-3')}
            >
              <span className="min-w-0 truncate text-[15px] font-semibold text-ink">{member.name}</span>
              <button
                type="button"
                disabled={pendingId !== null}
                onClick={() => void unblock(member)}
                className={abtn('line', 'sm')}
              >
                {pendingId === member.id ? <ISpin /> : null}
                <span>Unblock</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
