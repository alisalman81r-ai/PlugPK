// src/components/station/ChargerLive.tsx
'use client'

import { AlertTriangle, CheckCircle2, Flag, Loader2 } from '@/components/ui/icons'
import Link from 'next/link'
import * as React from 'react'

import { Dialog } from '@/components/ui/Dialog'
import { LiveStatusPill } from '@/components/ui/LiveStatusPill'
import { FAULT_CATEGORIES, FAULT_LABEL, NOT_REPORTED, type FaultCategory, type LiveView } from '@/lib/charger-status'
import { reportChargerFault } from '@/lib/db/fault-actions'
import { useNow } from '@/hooks/useNow'
import { liveSource } from '@/lib/live-source'
import { cn, formatRelativeTime } from '@/lib/utils'

/*
  Live status on a station page.

  The page is cached for a few minutes, so it renders with the status it was
  built with and then asks /api/live-status for the current one — once on
  load, then every minute while the tab is visible. One request per listing,
  shared by every charger card on the page.
*/

type Snapshot = Record<string, LiveView>

const POLL_MS = 60_000

const stores = new Map<string, { data: Snapshot | null; listeners: Set<() => void>; timer: number | null; inflight: boolean }>()

function storeFor(venue: string) {
  let store = stores.get(venue)
  if (!store) {
    store = { data: null, listeners: new Set(), timer: null, inflight: false }
    stores.set(venue, store)
  }
  return store
}

async function load(venue: string) {
  const store = storeFor(venue)
  if (store.inflight) return
  store.inflight = true
  try {
    const response = await fetch(`/api/live-status?venue=${encodeURIComponent(venue)}`, { cache: 'no-store' })
    if (!response.ok) return
    const body = (await response.json()) as { chargers?: Snapshot }
    if (body.chargers) {
      store.data = body.chargers
      store.listeners.forEach((listener) => listener())
    }
  } catch {
    // Offline or blocked: keep showing what the page was built with.
  } finally {
    store.inflight = false
  }
}

/** Ask for the current status now, e.g. after reporting a problem. */
export function refreshVenueLive(venue: string) {
  void load(venue)
}

function useVenueLive(venue: string): Snapshot | null {
  const store = storeFor(venue)
  const [, force] = React.useReducer((n: number) => n + 1, 0)

  React.useEffect(() => {
    store.listeners.add(force)
    if (store.listeners.size === 1) {
      void load(venue)
      store.timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void load(venue)
      }, POLL_MS)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load(venue)
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      store.listeners.delete(force)
      if (store.listeners.size === 0 && store.timer !== null) {
        window.clearInterval(store.timer)
        store.timer = null
      }
    }
  }, [store, venue])

  return store.data
}

/** The line under the pill: where the status comes from (lib/live-source.ts). */
export { liveSource }

export function ChargerLive({
  venue,
  connectorId,
  initial,
  chargerName,
  reportable = true,
}: {
  venue: string
  connectorId: string
  initial?: LiveView
  /** e.g. "CCS2 · 60 kW", to name the charger in the report form. */
  chargerName: string
  reportable?: boolean
}) {
  const snapshot = useVenueLive(venue)
  const now = useNow()
  const live = snapshot?.[connectorId] ?? initial ?? NOT_REPORTED
  const [reporting, setReporting] = React.useState(false)

  return (
    // On a phone it wraps under the charger's name, so it lines up on the left there.
    <div className="flex w-full flex-col items-start gap-1 text-left sm:w-auto sm:items-end sm:text-right">
      <LiveStatusPill status={live.status} />
      <p className="m-0 font-mono text-[11px] text-muted">{liveSource(live, now)}</p>
      {live.openFaults > 0 ? (
        <p className="m-0 flex items-center gap-1 text-[12px] font-medium text-amber-800">
          <AlertTriangle size={12} aria-hidden="true" />
          {live.openFaults === 1 ? 'A driver reported a problem' : `${live.openFaults} drivers reported problems`}
          {live.faultAt && now !== null ? ` · ${formatRelativeTime(live.faultAt)}` : ''}
        </p>
      ) : null}
      {reportable ? (
        <>
          <button
            type="button"
            onClick={() => setReporting(true)}
            className="mt-0.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[12px] font-semibold text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            <Flag size={12} aria-hidden="true" />
            Report a problem
          </button>
          <ReportFaultDialog
            open={reporting}
            onClose={() => setReporting(false)}
            venue={venue}
            connectorId={connectorId}
            chargerName={chargerName}
          />
        </>
      ) : null}
    </div>
  )
}

function ReportFaultDialog({
  open,
  onClose,
  venue,
  connectorId,
  chargerName,
}: {
  open: boolean
  onClose: () => void
  venue: string
  connectorId: string
  chargerName: string
}) {
  const [signedIn, setSignedIn] = React.useState<boolean | null>(null)
  const [category, setCategory] = React.useState<FaultCategory | ''>('')
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [sent, setSent] = React.useState(false)

  React.useEffect(() => {
    if (!open || signedIn !== null) return
    fetch('/api/me', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { user: unknown }) => setSignedIn(Boolean(body.user)))
      .catch(() => setSignedIn(false))
  }, [open, signedIn])

  const close = () => {
    onClose()
    if (sent) {
      setSent(false)
      setCategory('')
      setNote('')
    }
    setError(null)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!category) return setError('Choose what is wrong.')
    if (category === 'other' && !note.trim()) return setError('Tell the host what happened.')
    setBusy(true)
    setError(null)
    try {
      const result = await reportChargerFault({ venue, chargerId: connectorId, category, note })
      if (!result.ok) setError(result.message ?? 'Could not send the report.')
      else {
        setSent(true)
        refreshVenueLive(venue)
      }
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  const here = typeof window === 'undefined' ? '/' : `${window.location.pathname}#chargers`

  return (
    <Dialog open={open} onClose={close} title="Report a problem" description={chargerName}>
      {sent ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-left">
          <CheckCircle2 size={24} className="text-emerald-600" aria-hidden="true" />
          <p className="mb-0 mt-2 font-semibold text-ink">Thanks — the host has been told.</p>
          <p className="mb-0 mt-1 text-sm text-slate-700">
            Other drivers will see that a problem was reported. You can follow what happens in your charging history.
          </p>
          <button type="button" onClick={close} className="mt-4 h-10 rounded-full bg-ink px-5 text-sm font-semibold text-white">
            Done
          </button>
        </div>
      ) : signedIn === false ? (
        <div className="rounded-2xl border border-ink/10 bg-paper p-5 text-left">
          <p className="m-0 text-sm text-slate-700">Sign in to report a problem, so the host can follow up with you if they need to.</p>
          <Link
            href={`/login?redirect=${encodeURIComponent(here)}`}
            className="mt-4 inline-flex h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="text-left">
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2.5 text-sm font-semibold text-ink">What is wrong?</legend>
            <div className="grid gap-2">
              {FAULT_CATEGORIES.map((value) => (
                <label
                  key={value}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border-[1.5px] px-3.5 py-2.5 text-sm transition-colors',
                    category === value ? 'border-ink bg-ink/[.04] font-semibold text-ink' : 'border-ink/10 text-slate-700 hover:border-ink/30',
                  )}
                >
                  <input
                    type="radio"
                    name={`fault-${connectorId}`}
                    value={value}
                    checked={category === value}
                    onChange={() => setCategory(value)}
                    className="accent-ink"
                  />
                  {FAULT_LABEL[value]}
                </label>
              ))}
            </div>
          </fieldset>
          <label htmlFor={`fault-note-${connectorId}`} className="mb-1.5 mt-4 block text-sm font-semibold text-ink">
            What happened {category === 'other' ? <span aria-hidden="true">*</span> : <span className="font-normal text-muted">(optional)</span>}
          </label>
          <textarea
            id={`fault-note-${connectorId}`}
            rows={3}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. It shows an error after a minute and stops."
            className="w-full resize-y rounded-xl border-[1.5px] border-ink/15 bg-white px-3.5 py-2.5 text-sm text-ink outline-none transition-colors focus:border-ink"
          />
          {error ? (
            <p role="alert" className="mb-0 mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy || signedIn === null}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity disabled:opacity-50"
            >
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Flag size={16} aria-hidden="true" />}
              Send report
            </button>
            <p className="m-0 text-[12px] text-muted">The host sees your name and email to follow up.</p>
          </div>
        </form>
      )}
    </Dialog>
  )
}
