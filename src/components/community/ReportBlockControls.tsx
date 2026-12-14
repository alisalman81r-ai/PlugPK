// src/components/community/ReportBlockControls.tsx
'use client'

import { usePathname } from 'next/navigation'
import * as React from 'react'

import { abtn, ADLG, ADLG_BTNS, ADLG_H2, ADLG_P, ErrorNote } from '@/components/dashboard/dash-ui'
import { Flag, Loader2, Prohibit } from '@/components/ui/icons'
import { changeBlock } from '@/hooks/useBlockedMembers'
import { REPORT_REASONS, type ReportReason, type ReportTarget } from '@/lib/community-moderation'
import { reportCommunityContent } from '@/lib/db/moderation-actions'
import { cn } from '@/lib/utils'

import { signInHref } from './auth-links'

const LINK =
  '-mx-2 inline-flex h-11 items-center gap-1.5 rounded-full px-2 text-xs font-medium text-muted transition-colors hover:text-[#B42E05] focus-visible:outline-none focus-visible:shadow-focus'

export interface ReportBlockControlsProps {
  targetType: ReportTarget
  targetId: string
  authorId: string
  authorName: string
  /** The signed-in member's id; null when signed out. */
  viewerId: string | null
  className?: string
}

/**
 * Report and Block under a post or a reply, the same two actions the app has
 * (moderation-actions.ts). Reports go to Admin › Community › Reports. Nothing
 * is offered on the member's own post or reply, and signed out both lead to
 * sign-in.
 */
export function ReportBlockControls({ targetType, targetId, authorId, authorName, viewerId, className }: ReportBlockControlsProps) {
  const pathname = usePathname()
  const reportDialog = React.useRef<HTMLDialogElement>(null)
  const blockDialog = React.useRef<HTMLDialogElement>(null)
  const [reason, setReason] = React.useState<ReportReason | null>(null)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState<string | null>(null)
  const [reported, setReported] = React.useState(false)
  const reasonName = React.useId()

  if (viewerId && viewerId === authorId) return null
  const noun = targetType === 'comment' ? 'reply' : 'post'

  if (!viewerId) {
    return (
      <a href={signInHref(pathname)} className={cn(LINK, className)}>
        <Flag size={12} aria-hidden="true" />
        Sign in to report
      </a>
    )
  }

  const openReport = () => {
    setReason(null)
    setError(null)
    setDone(null)
    reportDialog.current?.showModal()
  }

  const sendReport = async () => {
    if (!reason) return
    setPending(true)
    setError(null)
    try {
      const result = await reportCommunityContent(targetType, targetId, reason)
      if (!result.ok) setError(result.message)
      else {
        setDone(result.message)
        setReported(true)
      }
    } catch {
      setError('Could not send that report. Try again.')
    } finally {
      setPending(false)
    }
  }

  const confirmBlock = async () => {
    setPending(true)
    setError(null)
    try {
      const result = await changeBlock({ id: authorId, name: authorName }, true)
      if (!result.ok) setError(result.message)
      else blockDialog.current?.close()
    } catch {
      setError('Could not block this member. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-3', className)}>
      <button type="button" onClick={openReport} disabled={reported} className={cn(LINK, reported && 'hover:text-muted')}>
        <Flag size={12} aria-hidden="true" />
        {reported ? 'Reported' : 'Report'}
      </button>
      <button
        type="button"
        onClick={() => {
          setError(null)
          blockDialog.current?.showModal()
        }}
        aria-label={`Block ${authorName}`}
        className={LINK}
      >
        <Prohibit size={12} aria-hidden="true" />
        Block
      </button>

      {/* A real dialog rather than window.confirm, which some in-app browsers suppress. */}
      <dialog ref={reportDialog} aria-labelledby={`${reasonName}-t`} data-lenis-prevent className={ADLG}>
        <h2 id={`${reasonName}-t`} className={ADLG_H2}>
          Report this {noun}
        </h2>
        {done ? (
          <>
            <p role="status" className={ADLG_P}>
              {done}
            </p>
            <div className={ADLG_BTNS}>
              <button type="button" onClick={() => reportDialog.current?.close()} className={abtn('ink', 'md')}>
                Done
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={ADLG_P}>Our team reviews every report. {authorName} is not told who reported it.</p>
            <fieldset className="mt-5 grid gap-2">
              <legend className="sr-only">Why are you reporting it?</legend>
              {REPORT_REASONS.map((item) => (
                <label
                  key={item.id}
                  className={cn(
                    'flex cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3 text-[15px] transition-colors',
                    reason === item.id ? 'border-ink bg-chalk' : 'border-ink/10 hover:border-ink/30',
                  )}
                >
                  <input
                    type="radio"
                    name={reasonName}
                    value={item.id}
                    checked={reason === item.id}
                    onChange={() => setReason(item.id)}
                    className="h-4 w-4 accent-ink"
                  />
                  {item.label}
                </label>
              ))}
            </fieldset>
            {error ? <ErrorNote className="mt-4">{error}</ErrorNote> : null}
            <div className={ADLG_BTNS}>
              <button type="button" disabled={pending} onClick={() => reportDialog.current?.close()} className={abtn('line', 'md')}>
                Cancel
              </button>
              <button type="button" disabled={pending || !reason} onClick={() => void sendReport()} className={abtn('danger', 'md')}>
                {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                <span>Send report</span>
              </button>
            </div>
          </>
        )}
      </dialog>

      <dialog ref={blockDialog} aria-labelledby={`${reasonName}-b`} data-lenis-prevent className={ADLG}>
        <h2 id={`${reasonName}-b`} className={ADLG_H2}>
          Block {authorName}?
        </h2>
        <p className={ADLG_P}>
          You won’t see their posts or replies, on the website or in the app. They are not told. You can unblock them in Account settings.
        </p>
        {error ? <ErrorNote className="mt-4">{error}</ErrorNote> : null}
        <div className={ADLG_BTNS}>
          <button type="button" disabled={pending} onClick={() => blockDialog.current?.close()} className={abtn('line', 'md')}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={() => void confirmBlock()} className={abtn('danger', 'md')}>
            {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
            <span>Block</span>
          </button>
        </div>
      </dialog>
    </span>
  )
}
