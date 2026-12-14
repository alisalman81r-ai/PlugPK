// src/app/invoice/[id]/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import {
  BALANCE_METHOD_LABEL,
  formatClock,
  formatDateLabel,
  formatSpan,
  minutesBetween,
  PAYOUT_METHOD_LABEL,
  sessionBill,
  type BalanceMethod,
  type PayoutMethod,
} from '@/lib/charger-host'
import { getAdminActor } from '@/lib/db/admin-access'
import { getInvoiceBooking } from '@/lib/db/host-queries'
import { loadListingFor } from '@/lib/db/portal-access'
import { getSessionUserId } from '@/lib/db/session'
import { formatPkr } from '@/lib/listing-application'

import { PrintButton } from './PrintButton'

/**
 * The invoice for one recorded charging session, made from what the host
 * recorded: the times, the energy the charger delivered, the price the
 * booking was made at, the advance already paid and how the rest was settled.
 *
 * Seen only by the driver, the partner who hosted it (and the team members
 * they gave Bookings to), or the plugpk team;
 * anyone else gets a 404, so an invoice number cannot be used to look one up.
 * Outside the site's layout so it prints as a single clean page. It states no
 * tax figures: none are collected, and none are invented.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Invoice', robots: { index: false, follow: false } }

const issued = (date: Date) =>
  new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' }).format(date)

export default async function InvoicePage({ params }: { params: { id: string } }) {
  const userId = await getSessionUserId()
  if (!userId || typeof params.id !== 'string' || params.id.length > 64) notFound()

  const booking = await getInvoiceBooking(params.id)
  if (!booking || booking.status !== 'completed' || booking.amountCharged === null || !booking.invoiceNo) notFound()
  const isDriver = booking.userId === userId
  // The listing's owner, or a team member they gave Bookings to.
  const isListingTeam = !isDriver && booking.businessId !== null && (await loadListingFor(booking.businessId, 'bookings')) !== null
  if (!isDriver && !isListingTeam && (await getAdminActor()) === null) notFound()
  const back = isDriver
    ? { href: '/dashboard/history', label: 'Charging history' }
    : isListingTeam
      ? { href: `/business/bookings?listing=${encodeURIComponent(booking.businessId!)}`, label: 'Bookings' }
      : { href: '/admin/bookings', label: 'Bookings' }

  const start = booking.sessionStart ?? booking.startTime
  const end = booking.sessionEnd ?? booking.endTime
  const bill = sessionBill({ amountCharged: booking.amountCharged, fee: booking.fee })
  const site = booking.station
    ? {
        name: booking.station.name,
        lines: [[booking.station.street, booking.station.area].filter(Boolean).join(', '), booking.station.city].filter(Boolean),
        phone: booking.station.phone,
        host: booking.station.network ? `${booking.station.network} · booked through plugpk` : 'Booked through plugpk',
      }
    : {
        name: booking.business?.businessName ?? 'Partner charger',
        lines: [booking.business?.address, booking.business?.city].filter((line): line is string => Boolean(line)),
        phone: booking.business?.phone ?? null,
        host: 'Hosted by a plugpk partner',
      }
  const rate = booking.pricePerKwh

  return (
    <main className="min-h-screen bg-paper px-4 py-8 text-ink print:bg-white print:p-0 sm:py-12">
      <div className="mx-auto mb-4 flex max-w-[760px] flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={back.href} className="text-sm font-semibold text-muted hover:text-ink">
          ← {back.label}
        </Link>
        <PrintButton />
      </div>

      <article className="mx-auto max-w-[760px] rounded-[24px] border border-ink/10 bg-white p-6 shadow-[0_30px_60px_-40px_rgba(11,12,14,.35)] print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none sm:p-10">
        <header className="flex flex-wrap items-start justify-between gap-6 border-b border-ink/10 pb-6">
          <div>
            <p className="m-0 font-display text-[28px] leading-none text-ink">
              plug<span className="text-ember">pk</span>
            </p>
            <p className="m-0 mt-2 text-sm text-muted">EV charging in Pakistan</p>
          </div>
          <div className="text-right">
            <h1 className="m-0 font-display text-[30px] font-normal leading-none">Charging invoice</h1>
            <p className="m-0 mt-2 font-mono text-sm text-ink">{booking.invoiceNo}</p>
            <p className="m-0 mt-1 text-sm text-muted">Issued {booking.completedAt ? issued(booking.completedAt) : formatDateLabel(booking.date)}</p>
          </div>
        </header>

        <section className="grid gap-6 border-b border-ink/10 py-6 sm:grid-cols-2">
          <div>
            <h2 className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Billed to</h2>
            <p className="m-0 mt-2 font-semibold">{booking.user.name}</p>
            <p className="m-0 text-sm text-muted">{booking.user.email}</p>
            {booking.vehicle ? <p className="m-0 mt-1 text-sm text-muted">{booking.vehicle}</p> : null}
          </div>
          <div>
            <h2 className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Charging site</h2>
            <p className="m-0 mt-2 font-semibold">{site.name}</p>
            {site.lines.map((line) => (
              <p key={line} className="m-0 text-sm text-muted">
                {line}
              </p>
            ))}
            {site.phone ? <p className="m-0 text-sm text-muted">{site.phone}</p> : null}
            <p className="m-0 mt-1 text-sm text-muted">{site.host}</p>
          </div>
        </section>

        <section className="border-b border-ink/10 py-6">
          <h2 className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Session</h2>
          <table className="mt-3 w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th className="py-2 pr-3 font-medium">Charger</th>
                <th className="py-2 pr-3 font-medium">Date and time</th>
                <th className="py-2 pr-3 font-medium">Duration</th>
                <th className="py-2 text-right font-medium">Energy</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-t border-ink/10 align-top">
                <td className="py-3 pr-3">{booking.chargerLabel}</td>
                <td className="py-3 pr-3">
                  {formatDateLabel(booking.date)}, {formatClock(start)} – {formatClock(end)}
                </td>
                <td className="py-3 pr-3 font-mono">{formatSpan(Math.max(0, minutesBetween(start, end)))}</td>
                <td className="py-3 text-right font-mono">{booking.deliveredKwh} kWh</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="py-6">
          <dl className="m-0 ml-auto grid max-w-[360px] gap-2.5 text-sm">
            <div className="flex justify-between gap-6">
              <dt className="text-muted">{rate ? `Energy · ${booking.deliveredKwh} kWh × ${formatPkr(rate)}` : 'Energy charge'}</dt>
              <dd className="m-0 font-mono font-semibold">{formatPkr(bill.total)}</dd>
            </div>
            <div className="flex justify-between gap-6">
              <dt className="text-muted">
                Advance paid{booking.payMethod ? ` (${PAYOUT_METHOD_LABEL[booking.payMethod as PayoutMethod] ?? booking.payMethod})` : ''}
              </dt>
              <dd className="m-0 font-mono">− {formatPkr(bill.advance)}</dd>
            </div>
            <div className="flex justify-between gap-6 border-t border-ink/10 pt-2.5">
              <dt className="font-semibold">{bill.refund > 0 ? 'Due back to you' : 'Balance paid'}</dt>
              <dd className="m-0 font-mono text-base font-semibold">{formatPkr(bill.refund > 0 ? bill.refund : bill.balance)}</dd>
            </div>
            {bill.balance > 0 && booking.balancePaidVia ? (
              <p className="m-0 text-right text-[13px] text-muted">Paid by {BALANCE_METHOD_LABEL[booking.balancePaidVia as BalanceMethod].toLowerCase()}</p>
            ) : bill.balance === 0 && bill.refund === 0 ? (
              <p className="m-0 text-right text-[13px] text-muted">Covered in full by the advance</p>
            ) : null}
          </dl>
        </section>

        <footer className="border-t border-ink/10 pt-5 text-[12px] leading-relaxed text-muted">
          <p className="m-0">
            Booking reference <span className="font-mono text-ink">{booking.reference}</span> · booked {formatDateLabel(booking.createdAt.toISOString().slice(0, 10))}.
          </p>
          <p className="m-0 mt-1">
            Times are Pakistan time. The energy is what the charger delivered, as recorded by the host after the session; the price is the
            one the booking was made at. Questions about this invoice go to the charging site first.
          </p>
        </footer>
      </article>
    </main>
  )
}
