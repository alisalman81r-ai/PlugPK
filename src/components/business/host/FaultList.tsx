// src/components/business/host/FaultList.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, CARD, EmptyCard, FormError, Ico, NOTE_TEXTAREA, Pill, type PillTone } from '@/components/admin/network-kit'
import { FAULT_LABEL, FAULT_STATUS_LABEL, OPEN_FAULT_STATUSES, type FaultStatus } from '@/lib/charger-status'
import { updateFaultReport } from '@/lib/db/fault-actions'
import { useNow } from '@/hooks/useNow'
import type { HostFaultView } from '@/lib/db/fault-queries'
import { setChargerLiveStatus, setStationChargerLiveStatus } from '@/lib/db/host-actions'
import { cn, formatRelativeTime } from '@/lib/utils'

import { LIFT, Reveal, useBizEntrance } from './biz-kit'

const TONE: Record<FaultStatus, { tone: PillTone; icon: 'alert' | 'clock' | 'okc' | 'x' }> = {
  open: { tone: 'warn', icon: 'alert' },
  acknowledged: { tone: 'warn', icon: 'clock' },
  resolved: { tone: 'ok', icon: 'okc' },
  dismissed: { tone: 'unk', icon: 'x' },
}

type Closing = 'resolved' | 'dismissed' | null

function FaultCard({ fault, target }: { fault: HostFaultView; target: { kind: 'business'; businessId: string } | { kind: 'team' } }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<string | null>(null)
  const [closing, setClosing] = React.useState<Closing>(null)
  const [note, setNote] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [markedDown, setMarkedDown] = React.useState(false)
  const now = useNow()
  const open = OPEN_FAULT_STATUSES.includes(fault.status)
  const tone = TONE[fault.status]

  const move = async (status: FaultStatus) => {
    setBusy(status)
    setError(null)
    const result = await updateFaultReport(fault.id, status, note).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(null)
    if (!result.ok) return setError(result.message ?? 'Could not update the report.')
    setClosing(null)
    setNote('')
    router.refresh()
  }

  /** Take the charger out of bookings and show it as broken, from the report itself. */
  const outOfService = async () => {
    setBusy('down')
    setError(null)
    const isStation = target.kind === 'team' && fault.listing?.kind === 'station'
    const result = await (isStation
      ? setStationChargerLiveStatus(fault.chargerId, 'out-of-service')
      : target.kind === 'business'
        ? setChargerLiveStatus(target.businessId, fault.chargerId, 'out-of-service')
        : Promise.resolve({ ok: false, message: 'Only the partner can change the status of their own charger.' })
    ).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(null)
    if (!result.ok) return setError(result.message ?? 'Could not change the status.')
    setMarkedDown(true)
    router.refresh()
  }

  const canMarkDown = target.kind === 'business' || fault.listing?.kind === 'station'

  return (
    <li data-biz-in="" className={cn(CARD, LIFT, 'p-5', open && 'border-[rgba(255,176,32,.55)]')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {fault.listing ? (
            <Link href={fault.listing.href} className="font-display text-lg font-normal leading-tight text-ink hover:underline">
              {fault.listing.name}
            </Link>
          ) : null}
          <p className="m-0 mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-ink [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-muted">
            <Ico name="plug" />
            {fault.chargerLabel}
          </p>
        </div>
        <Pill tone={tone.tone} icon={tone.icon}>
          {FAULT_STATUS_LABEL[fault.status]}
        </Pill>
      </div>

      <p className="mb-0 mt-3 text-[15px] font-semibold text-ink">{FAULT_LABEL[fault.category]}</p>
      {fault.note ? <p className="mb-0 mt-1 whitespace-pre-line text-sm text-ink/80">“{fault.note}”</p> : null}
      <p className="mb-0 mt-2 font-mono text-[11px] text-fog">
        Reported {now !== null ? formatRelativeTime(fault.createdAt) : ''} by {fault.reporter.name} ·{' '}
        <a href={`mailto:${fault.reporter.email}`} className="underline underline-offset-2">
          {fault.reporter.email}
        </a>
      </p>
      {fault.hostNote ? (
        <p className="mb-0 mt-2.5 rounded-xl bg-paper px-3 py-2 text-[13px] text-muted">
          <b className="text-ink">Your note:</b> {fault.hostNote}
        </p>
      ) : null}

      {open ? (
        <div className="mt-4 border-t border-ink/[.09] pt-4">
          {closing ? (
            <Reveal>
              <label htmlFor={`fault-note-${fault.id}`} className="block text-sm font-medium text-ink">
                {closing === 'resolved' ? 'What was fixed?' : 'Why is this being closed?'} The driver sees this.{' '}
                <span aria-hidden="true">*</span>
              </label>
              <textarea
                id={`fault-note-${fault.id}`}
                rows={2}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={closing === 'resolved' ? 'e.g. Replaced the cable; tested with two cars.' : 'e.g. Checked twice, the charger works.'}
                className={NOTE_TEXTAREA}
              />
              <div className="mt-2.5 flex flex-wrap gap-2">
                <button type="button" onClick={() => move(closing)} disabled={!!busy || !note.trim()} className={btnClass('ink', 'sm')}>
                  {busy === closing ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
                  {closing === 'resolved' ? 'Mark fixed' : 'Close report'}
                </button>
                <button type="button" onClick={() => setClosing(null)} disabled={!!busy} className={btnClass('line', 'sm')}>
                  Back
                </button>
              </div>
            </Reveal>
          ) : (
            <div className="flex flex-wrap gap-2">
              {fault.status === 'open' ? (
                <button type="button" onClick={() => move('acknowledged')} disabled={!!busy} className={btnClass('line', 'sm')}>
                  {busy === 'acknowledged' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="clock" />}
                  Looking into it
                </button>
              ) : null}
              <button type="button" onClick={() => setClosing('resolved')} disabled={!!busy} className={btnClass('ink', 'sm')}>
                <Ico name="check" />
                Fixed
              </button>
              <button type="button" onClick={() => setClosing('dismissed')} disabled={!!busy} className={btnClass('line', 'sm')}>
                <Ico name="x" />
                Not a fault
              </button>
              {canMarkDown ? (
                <button
                  type="button"
                  onClick={outOfService}
                  disabled={!!busy || markedDown}
                  className={cn(btnClass('danger', 'sm'), 'ml-auto')}
                  title="Shows the charger as Out of service and stops new bookings on it"
                >
                  {busy === 'down' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Ico name="alert" />}
                  {markedDown ? 'Marked out of service' : 'Mark charger out of service'}
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : fault.resolvedAt ? (
        <p className="mb-0 mt-3 font-mono text-[11px] text-fog">Closed {now !== null ? formatRelativeTime(fault.resolvedAt) : ''}</p>
      ) : null}
      {error ? (
        <div className="mt-3">
          <FormError>{error}</FormError>
        </div>
      ) : null}
    </li>
  )
}

/** Driver fault reports, open first. */
export function FaultList({
  faults,
  target,
}: {
  faults: HostFaultView[]
  target: { kind: 'business'; businessId: string } | { kind: 'team' }
}) {
  const root = React.useRef<HTMLDivElement>(null)
  useBizEntrance(root)

  if (faults.length === 0) {
    return (
      <EmptyCard
        icon="okc"
        title="No problems reported"
        text="When a driver reports a problem with a charger from its page, it appears here for you to look into."
      />
    )
  }
  const open = faults.filter((fault) => OPEN_FAULT_STATUSES.includes(fault.status))
  const closed = faults.filter((fault) => !OPEN_FAULT_STATUSES.includes(fault.status))
  return (
    <div ref={root} className="grid gap-6">
      {[
        ['Needs a look', open],
        ['Closed', closed],
      ].map(([label, list]) =>
        (list as HostFaultView[]).length > 0 ? (
          <section key={label as string} aria-label={label as string}>
            <h3 data-biz-in="" className="m-0 mb-2.5 flex items-center gap-2.5 px-1 font-mono text-xs font-semibold uppercase tracking-[0.12em] text-ink">
              {label as string}
              <span className="font-sans text-[13px] font-medium normal-case tracking-normal text-muted">{(list as HostFaultView[]).length}</span>
              <i aria-hidden="true" className="h-px flex-1 bg-ink/[.09]" />
            </h3>
            <ul className="m-0 grid list-none gap-3 p-0">
              {(list as HostFaultView[]).map((fault) => (
                <FaultCard key={fault.id} fault={fault} target={target} />
              ))}
            </ul>
          </section>
        ) : null,
      )}
    </div>
  )
}
