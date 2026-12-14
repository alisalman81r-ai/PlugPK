// src/components/business/schedule/ScheduleManager.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { AdmIcon } from '@/components/admin/admin-icons'
import { Fld, FormError, IN } from '@/components/admin/network-kit'
import { karachiNow } from '@/lib/charger-host'
import { CLOSURE_LABEL, describeClosure, type ClosureKind } from '@/lib/closures'
import type { ClosureView } from '@/lib/db/closure-queries'
import { addClosure, removeClosure, saveWeeklyHours } from '@/lib/db/schedule-actions'
import type { OperatingHours } from '@/lib/types'
import { cn } from '@/lib/utils'
import { DAY_LABEL, DEFAULT_WEEK, WEEK_DAYS } from '@/lib/weekly-hours'

import { FormOk, Toggle } from '../host/biz-kit'

/**
 * The Opening hours page: the station's week, and closures planned ahead.
 * Drivers see the week on the listing; bookings on a day follow that day's
 * hours, and none can overlap a planned closure. Every save goes through a
 * server action that checks the account may change the schedule.
 */

const KIND_TONE: Record<ClosureKind, string> = {
  closed: 'pill--bad',
  holiday: 'pill--warn',
  maintenance: 'pill--unk',
}


export function ScheduleManager({
  businessId,
  week,
  closures,
}: {
  businessId: string
  /** Null until the host sets one. */
  week: OperatingHours | null
  closures: ClosureView[]
}) {
  return (
    <>
      <WeekEditor businessId={businessId} initial={week} />
      <ClosuresCard businessId={businessId} closures={closures} />
    </>
  )
}

function WeekEditor({ businessId, initial }: { businessId: string; initial: OperatingHours | null }) {
  const router = useRouter()
  const [week, setWeek] = React.useState<OperatingHours>(initial ?? DEFAULT_WEEK)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState<string | null>(null)

  const setDay = (day: (typeof WEEK_DAYS)[number], patch: Partial<OperatingHours['monday']>) =>
    setWeek((current) => ({ ...current, [day]: { ...current[day], ...patch } }))

  const copyMonday = () =>
    setWeek((current) => ({
      ...current,
      ...Object.fromEntries(WEEK_DAYS.map((day) => [day, { ...current.monday }])),
    }))

  const save = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const result = await saveWeeklyHours(businessId, week)
      if (!result.ok) {
        setError(result.message ?? 'Could not save the hours.')
        return
      }
      setDone(result.message ?? 'Saved.')
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="week" className="card">
      <div className="chead">
        <div className="min-w-0">
          <h2 id="week">Weekly hours</h2>
          <p>
            {initial
              ? 'Drivers see these on your listing, and bookings on each day follow that day’s hours.'
              : 'Not set yet — drivers are told your hours were not given. Set them once and they show on your listing.'}
          </p>
        </div>
        <label className="flex items-center gap-2.5 text-[14px] font-semibold text-ink">
          Open 24 hours
          <Toggle checked={week.is24Hours} onChange={(on) => setWeek((current) => ({ ...current, is24Hours: on }))} label="Open 24 hours" />
        </label>
      </div>
      <div className="cbody grid gap-4">
        {week.is24Hours ? (
          <p className="m-0 rounded-[14px] bg-ink px-4 py-3 text-[14px] text-white/80">
            <b className="text-volt">Open 24 hours, every day.</b> Drivers can book any time; plan holidays and maintenance below.
          </p>
        ) : (
          <>
            <ul className="m-0 grid list-none gap-2 p-0" aria-label="Hours by day">
              {WEEK_DAYS.map((day) => {
                const entry = week[day]
                const open = !entry.isClosed
                return (
                  <li
                    key={day}
                    className={cn(
                      'grid items-center gap-3 rounded-[14px] border border-ink/[.08] px-4 py-2.5 sm:grid-cols-[130px_auto_minmax(0,1fr)]',
                      open ? 'bg-white' : 'bg-paper',
                    )}
                  >
                    <b className="text-[14.5px] font-semibold text-ink">{DAY_LABEL[day]}</b>
                    <label className="flex items-center gap-2.5 text-[13.5px] text-muted">
                      <Toggle
                        checked={open}
                        onChange={(on) => setDay(day, on ? { isClosed: false, open: entry.open || '09:00', close: entry.close || '21:00' } : { isClosed: true })}
                        label={`${DAY_LABEL[day]} open`}
                      />
                      <span className="w-[52px]">{open ? 'Open' : 'Closed'}</span>
                    </label>
                    {open ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="time"
                          aria-label={`${DAY_LABEL[day]} opens`}
                          className={cn(IN, 'h-10 max-w-[150px] px-3 font-mono')}
                          value={entry.open}
                          onChange={(e) => setDay(day, { open: e.target.value })}
                        />
                        <span className="text-muted">to</span>
                        <input
                          type="time"
                          aria-label={`${DAY_LABEL[day]} closes`}
                          className={cn(IN, 'h-10 max-w-[150px] px-3 font-mono')}
                          value={entry.close}
                          onChange={(e) => setDay(day, { close: e.target.value })}
                        />
                      </div>
                    ) : (
                      <span className="text-[13.5px] text-muted">No charging or bookings</span>
                    )}
                  </li>
                )
              })}
            </ul>
            <div>
              <button type="button" className="btn btn--line btn--sm" onClick={copyMonday}>
                <AdmIcon name="refresh" />
                Copy Monday to every day
              </button>
            </div>
          </>
        )}

        {error ? <FormError>{error}</FormError> : null}
        {done ? <FormOk>{done}</FormOk> : null}
        <div>
          <button type="button" className="btn btn--ink" onClick={save} disabled={busy}>
            {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="check" />}
            Save hours
          </button>
        </div>
      </div>
    </section>
  )
}

function ClosuresCard({ businessId, closures }: { businessId: string; closures: ClosureView[] }) {
  const router = useRouter()
  const today = karachiNow().date
  const [kind, setKind] = React.useState<ClosureKind>('holiday')
  const [fromDate, setFromDate] = React.useState(today)
  const [toDate, setToDate] = React.useState(today)
  const [startTime, setStartTime] = React.useState('14:00')
  const [endTime, setEndTime] = React.useState('16:00')
  const [note, setNote] = React.useState('')
  const [busy, setBusy] = React.useState<string | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState<string | null>(null)

  const add = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy('add')
    setError(null)
    setDone(null)
    try {
      const result = await addClosure(
        businessId,
        kind === 'maintenance' ? { kind, fromDate, startTime, endTime, note } : { kind, fromDate, toDate, note },
      )
      if (!result.ok) {
        setError(result.message ?? 'Could not plan the closure.')
        return
      }
      setDone(result.message ?? 'Planned.')
      setNote('')
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const remove = async (id: string) => {
    setBusy(id)
    setError(null)
    setDone(null)
    try {
      const result = await removeClosure(businessId, id)
      if (!result.ok) {
        setError(result.message ?? 'Could not remove it.')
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
    <section aria-labelledby="closures" className="card">
      <div className="chead">
        <div className="min-w-0">
          <h2 id="closures">Holidays, maintenance and closures</h2>
          <p>Plan the times nobody can charge here. Drivers are told, and no booking can be made over them.</p>
        </div>
      </div>

      {closures.length > 0 ? (
        <ul className="m-0 list-none border-b border-ink/[.07] p-0" aria-label="Planned closures">
          {closures.map((closure) => (
            <li key={closure.id} className="flex flex-wrap items-center gap-3 border-b border-ink/[.07] px-[22px] py-3.5 last:border-b-0">
              <span className={cn('pill', KIND_TONE[closure.kind])}>{CLOSURE_LABEL[closure.kind]}</span>
              {closure.running ? (
                <span className="pill pill--bad">
                  <i className="dot dot--bad" aria-hidden="true" />
                  Now
                </span>
              ) : null}
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[14.5px] font-semibold text-ink">{describeClosure(closure)}</p>
                <p className="m-0 text-[12.5px] text-muted">
                  {closure.note ? `${closure.note} · ` : ''}Added by {closure.createdByName}
                </p>
              </div>
              <button
                type="button"
                className="btn btn--line btn--sm"
                onClick={() => remove(closure.id)}
                disabled={busy !== null}
                aria-label={`Remove ${CLOSURE_LABEL[closure.kind].toLowerCase()} ${describeClosure(closure)}`}
              >
                {busy === closure.id ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="trash" />}
                {closure.running ? 'End now' : 'Remove'}
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <form className="cbody grid gap-4" onSubmit={add}>
        <div role="radiogroup" aria-label="Kind of closure" className="grid gap-2 sm:grid-cols-3">
          {(
            [
              { value: 'holiday', label: 'Holiday', hint: 'Whole days, e.g. Eid' },
              { value: 'maintenance', label: 'Maintenance window', hint: 'A few hours on one day' },
              { value: 'closed', label: 'Temporary closure', hint: 'Whole days, any reason' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={kind === option.value}
              onClick={() => setKind(option.value)}
              className={cn(
                'rounded-2xl border-[1.5px] px-4 py-3 text-left transition-[border-color,background-color] duration-200',
                kind === option.value ? 'border-ink bg-ink text-white' : 'border-ink/[.09] bg-white hover:border-ink/30',
              )}
            >
              <b className="block text-[14.5px] font-semibold">{option.label}</b>
              <span className={cn('block text-[12.5px]', kind === option.value ? 'text-white/70' : 'text-muted')}>{option.hint}</span>
            </button>
          ))}
        </div>

        {kind === 'maintenance' ? (
          <div className="grid gap-3 sm:grid-cols-3">
            <Fld label="Day" htmlFor="cl-day">
              <input id="cl-day" type="date" min={today} className={cn(IN, 'font-mono')} value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </Fld>
            <Fld label="From" htmlFor="cl-start">
              <input id="cl-start" type="time" className={cn(IN, 'font-mono')} value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Fld>
            <Fld label="Until" htmlFor="cl-end">
              <input id="cl-end" type="time" className={cn(IN, 'font-mono')} value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Fld>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <Fld label="First day" htmlFor="cl-from">
              <input
                id="cl-from"
                type="date"
                min={today}
                className={cn(IN, 'font-mono')}
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value)
                  if (toDate < e.target.value) setToDate(e.target.value)
                }}
              />
            </Fld>
            <Fld label="Last day" htmlFor="cl-to">
              <input id="cl-to" type="date" min={fromDate} className={cn(IN, 'font-mono')} value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </Fld>
          </div>
        )}

        <Fld label="Note for drivers" htmlFor="cl-note" optional>
          <input
            id="cl-note"
            className={IN}
            maxLength={120}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={kind === 'maintenance' ? 'Charger servicing' : kind === 'holiday' ? 'Closed for Eid' : 'Renovation'}
          />
        </Fld>

        {error ? <FormError>{error}</FormError> : null}
        {done ? <FormOk>{done}</FormOk> : null}
        <div>
          <button type="submit" className="btn btn--ink" disabled={busy !== null}>
            {busy === 'add' ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="plus" />}
            Plan it
          </button>
        </div>
      </form>
    </section>
  )
}
