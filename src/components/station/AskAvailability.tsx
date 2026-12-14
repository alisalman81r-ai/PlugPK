// src/components/station/AskAvailability.tsx
'use client'

import Link from 'next/link'
import * as React from 'react'

import { karachiNow } from '@/lib/charger-host'
import { askAvailability } from '@/lib/db/host-actions'
import { cn } from '@/lib/utils'

/**
 * "Will a charger be free on Friday at 6?" — a driver's question to a
 * partner station, for a time the booking panel does not offer or when they
 * would rather ask than book. The station's answer shows under My bookings.
 */
export function AskAvailability({ businessId, stationPath }: { businessId: string; stationPath: string }) {
  const today = karachiNow().date
  const [open, setOpen] = React.useState(false)
  // Same day only, like bookings.
  const date = today
  const [time, setTime] = React.useState('18:00')
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [state, setState] = React.useState<{ tone: 'ok' | 'error' | 'signin'; text: string } | null>(null)

  const send = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setState(null)
    try {
      const result = await askAvailability(businessId, date, time, note)
      if (!result.ok) {
        const signIn = /sign in/i.test(result.message ?? '')
        setState({ tone: signIn ? 'signin' : 'error', text: result.message ?? 'Could not send the question.' })
        return
      }
      setState({ tone: 'ok', text: 'Sent. The station’s answer will appear under My bookings.' })
      setNote('')
    } catch {
      setState({ tone: 'error', text: 'Could not reach plugpk. Check your connection and try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 rounded-[22px] border border-ink/10 bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 font-semibold text-ink">Not the time you need?</p>
          <p className="m-0 mt-0.5 text-sm text-muted">Ask the station whether a charger will be free later today.</p>
        </div>
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex h-10 items-center rounded-full border border-ink/15 px-4 text-sm font-semibold text-ink transition-colors hover:border-ink"
          >
            Ask about availability
          </button>
        ) : null}
      </div>
      {open ? (
        <form onSubmit={send} className="mt-4 grid gap-2.5">
          <div className="flex flex-wrap gap-2">
            <input
              type="time"
              aria-label="Time today"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="h-11 rounded-xl border border-ink/15 bg-white px-3 font-mono text-sm text-ink"
            />
          </div>
          <input
            aria-label="Your question"
            value={note}
            maxLength={300}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. I need about an hour on the CCS2 charger."
            className="h-11 rounded-xl border border-ink/15 bg-white px-3 text-sm text-ink"
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-volt hover:text-ink disabled:opacity-60"
            >
              {busy ? 'Sending…' : 'Send question'}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-muted hover:text-ink">
              Cancel
            </button>
          </div>
        </form>
      ) : null}
      {state ? (
        <p
          role="status"
          className={cn(
            'm-0 mt-3 text-sm',
            state.tone === 'ok' ? 'text-[#12804a]' : 'text-[#c2410c]',
          )}
        >
          {state.text}{' '}
          {state.tone === 'signin' ? (
            <Link href={`/login?redirect=${encodeURIComponent(stationPath)}`} className="font-semibold text-ink underline">
              Sign in
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  )
}
