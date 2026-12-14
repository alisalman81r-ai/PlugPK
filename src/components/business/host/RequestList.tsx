// src/components/business/host/RequestList.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, CARD, EmptyCard, FormError, Ico, NOTE_TEXTAREA, Pill, type PillTone } from '@/components/admin/network-kit'
import { BOOKING_STATUS_LABEL, formatClock, formatDateLabel, type BookingStatus } from '@/lib/charger-host'
import { answerRequest } from '@/lib/db/host-actions'
import type { StationRequestView } from '@/lib/db/host-queries'
import { cn, formatRelativeTime } from '@/lib/utils'

import { LIFT, useBizEntrance } from './biz-kit'

/**
 * What drivers have asked the station: to move their booking (accepting moves
 * it, held to every booking rule), or whether a charger is free at a time
 * (answered in writing). Open requests first.
 */

const STATE: Record<StationRequestView['status'], { label: string; tone: PillTone }> = {
  open: { label: 'Waiting for you', tone: 'warn' },
  accepted: { label: 'Accepted', tone: 'ok' },
  declined: { label: 'Declined', tone: 'bad' },
  answered: { label: 'Answered', tone: 'unk' },
  withdrawn: { label: 'Withdrawn', tone: 'unk' },
}

function RequestCard({ request }: { request: StationRequestView }) {
  const router = useRouter()
  const [reply, setReply] = React.useState('')
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const open = request.status === 'open'
  // A move or more time both change a booking; accepting applies it under the booking lock.
  const change = request.kind === 'slot-change' || request.kind === 'extend'
  const extend = request.kind === 'extend'

  const act = async (action: 'accept' | 'decline' | 'answer') => {
    setBusy(action)
    setError(null)
    try {
      const result = await answerRequest(request.id, action, reply)
      if (!result.ok) {
        setError(result.message ?? 'Could not answer.')
        return
      }
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <li data-biz-in="" className={cn(CARD, LIFT, 'p-5', open && 'border-[rgba(255,176,32,.55)]')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">
            {extend ? 'More time' : change ? 'Change of time' : 'Availability question'} · {formatRelativeTime(request.createdAt)}
          </p>
          <p className="m-0 mt-1.5 text-[15px] text-ink">
            <b className="font-semibold">{request.driver.name}</b>{' '}
            {extend ? (
              <>
                asks for <b className="font-semibold">{request.extraMinutes} more minutes</b> on their booking
              </>
            ) : (
              <>
                {change ? 'asks to move their booking to' : 'asks if a charger is free on'}{' '}
                <b className="font-semibold">
                  {formatDateLabel(request.date)}, {formatClock(request.startTime)}
                </b>
                {request.chargerId && request.booking ? ' on another charger' : ''}
              </>
            )}
          </p>
          {change && request.booking ? (
            <p className="m-0 mt-1 text-[13px] text-muted">
              Booked now: {formatDateLabel(request.booking.date)}, {formatClock(request.booking.startTime)}–{formatClock(request.booking.endTime)} ·{' '}
              {request.booking.chargerLabel} · {BOOKING_STATUS_LABEL[request.booking.status as BookingStatus] ?? request.booking.status}
            </p>
          ) : null}
          {request.note ? <p className="m-0 mt-2 rounded-xl bg-paper px-3 py-2 text-[14px] text-ink">“{request.note}”</p> : null}
          <p className="m-0 mt-1.5 text-[12.5px] text-muted">{request.driver.email}</p>
        </div>
        <Pill tone={STATE[request.status].tone}>{STATE[request.status].label}</Pill>
      </div>

      {open ? (
        <div className="mt-4 grid gap-2.5 border-t border-ink/[.09] pt-4">
          <textarea
            aria-label="Your reply"
            rows={2}
            maxLength={300}
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            placeholder={change ? 'Reply to the driver (optional)' : 'e.g. Yes, charger 2 is usually free then — book it from the station page.'}
            className={NOTE_TEXTAREA}
          />
          <div className="flex flex-wrap gap-2">
            {change ? (
              <button type="button" onClick={() => act('accept')} disabled={busy !== null} className={btnClass('ink', 'sm')}>
                {busy === 'accept' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
                Accept and move the booking
              </button>
            ) : (
              <button type="button" onClick={() => act('answer')} disabled={busy !== null || !reply.trim()} className={btnClass('ink', 'sm')}>
                {busy === 'answer' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
                Send answer
              </button>
            )}
            <button type="button" onClick={() => act('decline')} disabled={busy !== null} className={btnClass('line', 'sm')}>
              {busy === 'decline' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="x" />}
              Decline
            </button>
          </div>
        </div>
      ) : request.reply || request.answeredByName ? (
        <p className="m-0 mt-3 border-t border-ink/[.09] pt-3 text-[13.5px] text-muted">
          {request.answeredByName ? `${request.answeredByName} replied` : 'Replied'}
          {request.answeredAt ? ` ${formatRelativeTime(request.answeredAt)}` : ''}
          {request.reply ? `: “${request.reply}”` : '.'}
        </p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <FormError>{error}</FormError>
        </div>
      ) : null}
    </li>
  )
}

export function RequestList({ requests }: { requests: StationRequestView[] }) {
  const root = React.useRef<HTMLUListElement>(null)
  useBizEntrance(root)
  if (requests.length === 0) {
    return (
      <EmptyCard
        icon="inbox"
        title="No requests"
        text="When a driver asks to move a booking, or asks whether a charger is free, it appears here."
      />
    )
  }
  return (
    <ul ref={root} className="m-0 grid list-none gap-3 p-0">
      {requests.map((request) => (
        <RequestCard key={request.id} request={request} />
      ))}
    </ul>
  )
}
