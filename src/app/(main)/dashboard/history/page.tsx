// src/app/(main)/dashboard/history/page.tsx
import type { Metadata } from 'next'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import Link from 'next/link'
import { redirect } from 'next/navigation'

import { DashboardLayout } from '@/components/dashboard/DashboardLayout'
import { IBattery } from '@/components/dashboard/acct-icons'
import { EmptyPanel, GROUP_LABEL, PANEL } from '@/components/dashboard/dash-ui'
import { Tag, type TagTone } from '@/components/v2/ui'
import { formatClock, formatDateLabel, formatSpan, minutesBetween } from '@/lib/charger-host'
import { FAULT_LABEL, FAULT_STATUS_LABEL, type FaultStatus } from '@/lib/charger-status'
import { getMyFaults } from '@/lib/db/fault-queries'
import { getMyBookings } from '@/lib/db/host-queries'
import { getDashboardShell } from '@/lib/db/queries'
import { getCurrentProfile } from '@/lib/db/session-actions'
import { formatPkr } from '@/lib/listing-application'
import { formatRelativeTime } from '@/lib/utils'

/**
 * Every session this account has charged through a booking, as the host
 * recorded it — when, how long, how much energy, what it cost — each with its
 * invoice; and the problems this account has reported, with what the host did.
 *
 * Only recorded sessions count. A booking that was never charged (cancelled,
 * declined, no-show) is not a session, and nothing here is estimated.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Charging history' }

const FAULT_TONE: Record<FaultStatus, TagTone> = {
  open: 'amber',
  acknowledged: 'amber',
  resolved: 'green',
  dismissed: 'plain',
}

export default async function Page() {
  // Bookings are off for now (lib/bookings-live.ts).
  if (!BOOKINGS_LIVE) redirect('/dashboard')
  const profile = await getCurrentProfile()
  if (!profile) redirect('/login?redirect=/dashboard/history')

  const [shell, bookings, faults] = await Promise.all([getDashboardShell(profile), getMyBookings(profile.id), getMyFaults(profile.id)])
  const sessions = bookings.filter((booking) => booking.status === 'completed')

  const totalKwh = Math.round(sessions.reduce((sum, session) => sum + (session.deliveredKwh ?? 0), 0) * 10) / 10
  const totalSpent = sessions.reduce((sum, session) => sum + (session.amountCharged ?? 0), 0)
  const totalMinutes = sessions.reduce(
    (sum, session) => sum + Math.max(0, minutesBetween(session.sessionStart ?? session.startTime, session.sessionEnd ?? session.endTime)),
    0,
  )
  const perUnit = totalKwh > 0 ? Math.round(totalSpent / totalKwh) : null

  return (
    <DashboardLayout
      title="Charging history."
      subtitle={sessions.length > 0 ? `${sessions.length} session${sessions.length === 1 ? '' : 's'} · ${totalKwh} kWh` : 'Sessions you have charged'}
      user={shell.user}
      stats={shell.stats}
    >
      {sessions.length === 0 ? (
        <EmptyPanel
          icon={<IBattery />}
          title="No charging sessions yet."
          body="When you charge at a booked slot, the host records the session and it appears here with its invoice."
          href="/dashboard/bookings"
          cta="See my bookings"
        />
      ) : (
        <div className="flex flex-col gap-[18px]">
          <section aria-label="Totals" className={PANEL}>
            <dl className="m-0 grid grid-cols-2 gap-5 sm:grid-cols-4">
              {[
                ['Sessions', String(sessions.length)],
                ['Energy', `${totalKwh} kWh`],
                ['Spent', formatPkr(totalSpent)],
                ['Average', perUnit ? `${formatPkr(perUnit)}/kWh` : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
                  <dd className="m-0 mt-2 font-mono text-[24px] font-semibold leading-none tabular-nums text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mb-0 mt-4 text-[13px] text-muted">Time on chargers: {formatSpan(totalMinutes)}. Figures are what each host recorded from their charger.</p>
          </section>

          <section>
            <h2 className={`${GROUP_LABEL} mb-3 mt-2.5`}>Sessions</h2>
            <ul className="m-0 grid list-none gap-3 p-0">
              {sessions.map((session) => {
                const start = session.sessionStart ?? session.startTime
                const end = session.sessionEnd ?? session.endTime
                return (
                  <li key={session.id} className={`${PANEL} !p-5`}>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link href={session.listingHref} className="font-display text-[22px] leading-[1.15] text-ink decoration-volt decoration-2 underline-offset-4 hover:underline">
                          {session.listingName}
                        </Link>
                        <p className="m-0 mt-1 text-[13px] text-muted">
                          {session.listingCity ? `${session.listingCity} · ` : ''}
                          {session.chargerLabel}
                        </p>
                      </div>
                      <a
                        href={`/invoice/${session.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 items-center rounded-full border border-ink/15 px-3.5 text-sm font-semibold text-ink transition-colors hover:border-ink"
                      >
                        Invoice
                      </a>
                    </div>
                    <dl className="m-0 mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
                      {[
                        ['When', `${formatDateLabel(session.date)}, ${formatClock(start)} – ${formatClock(end)}`],
                        ['Duration', formatSpan(Math.max(0, minutesBetween(start, end)))],
                        ['Energy', `${session.deliveredKwh ?? '—'} kWh`],
                        ['Cost', session.amountCharged !== null ? formatPkr(session.amountCharged) : '—'],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</dt>
                          <dd className="m-0 mt-1 font-mono text-sm font-semibold tabular-nums text-ink">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {session.invoiceNo ? <p className="mb-0 mt-3 font-mono text-[11px] text-muted">Invoice {session.invoiceNo}</p> : null}
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      )}

      {faults.length > 0 ? (
        <section className="mt-[18px]">
          <h2 className={`${GROUP_LABEL} mb-3 mt-2.5`}>Problems you reported</h2>
          <ul className="m-0 grid list-none gap-3 p-0">
            {faults.map((fault) => (
              <li key={fault.id} className={`${PANEL} !p-5`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={fault.listingHref} className="font-display text-[20px] leading-[1.15] text-ink hover:underline">
                      {fault.listingName}
                    </Link>
                    <p className="m-0 mt-1 text-[13px] text-muted">
                      {fault.chargerLabel} · {formatRelativeTime(fault.createdAt)}
                    </p>
                  </div>
                  <Tag tone={FAULT_TONE[fault.status]} mono>
                    {FAULT_STATUS_LABEL[fault.status]}
                  </Tag>
                </div>
                <p className="mb-0 mt-3 text-sm font-semibold text-ink">{FAULT_LABEL[fault.category]}</p>
                {fault.note ? <p className="mb-0 mt-1 text-sm text-muted">“{fault.note}”</p> : null}
                {fault.hostNote ? (
                  <p className="mb-0 mt-3 rounded-[14px] bg-paper px-4 py-3 text-sm text-ink">
                    <span className="font-semibold">Host:</span> {fault.hostNote}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </DashboardLayout>
  )
}
