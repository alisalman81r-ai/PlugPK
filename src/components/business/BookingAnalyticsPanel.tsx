// src/components/business/BookingAnalyticsPanel.tsx
import Link from 'next/link'

import type { BookingAnalytics } from '@/lib/db/booking-analytics'
import { cn } from '@/lib/utils'
import { DAY_LABEL, WEEK_DAYS } from '@/lib/weekly-hours'

import { BizKpi } from './BizKpi'

/**
 * Bookings over a period: how many, how busy the chargers were, energy sold,
 * estimated revenue and the hours drivers come. Every figure is counted from
 * the station's booking rows (booking-analytics.ts); none is a stand-in.
 */

const hourLabel = (hour: number) => (hour === 0 ? '12am' : hour < 12 ? `${hour}am` : hour === 12 ? '12pm' : `${hour - 12}pm`)

export function BookingAnalyticsPanel({ data, rangeHref }: { data: BookingAnalytics; rangeHref: (days: number) => string }) {
  const peak = Math.max(...data.byHour, 0)
  const topHours = data.byHour
    .map((count, hour) => ({ hour, count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
  const busiestDay = WEEK_DAYS.reduce((best, day) => (data.byWeekday[day] > data.byWeekday[best] ? day : best), WEEK_DAYS[0])
  const dayPeak = Math.max(...WEEK_DAYS.map((day) => data.byWeekday[day]), 0)
  const empty = data.totals.bookings === 0

  return (
    <section aria-labelledby="booking-analytics" className="grid gap-[18px]">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h2 id="booking-analytics" className="m-0 font-display text-[26px] font-normal leading-[1.1] text-ink">
            Bookings and charging
          </h2>
          <p className="m-0 mt-1.5 text-[14px] text-muted">
            The last {data.days} days, counted from your bookings. Revenue is an estimate at the prices each booking was made on.
          </p>
        </div>
        <nav aria-label="Period" className="flex gap-1 rounded-xl bg-white p-1 shadow-e1">
          {[7, 30, 90].map((days) => (
            <Link
              key={days}
              href={rangeHref(days)}
              aria-current={days === data.days ? 'page' : undefined}
              className={cn(
                'inline-flex h-9 items-center rounded-lg px-3.5 font-mono text-[13px] font-semibold transition-colors',
                days === data.days ? 'bg-ink text-white' : 'text-ink hover:bg-chalk',
              )}
            >
              {days} days
            </Link>
          ))}
        </nav>
      </div>

      <div className="biz-kpis">
        <BizKpi
          lit
          icon="calok"
          label="Bookings"
          value={data.totals.bookings}
          note={`${data.totals.completed} completed · ${data.totals.noShows} no-show${data.totals.noShows === 1 ? '' : 's'} · ${data.totals.cancelled} cancelled`}
        />
        <BizKpi
          icon="pulse"
          label="Charger utilisation"
          value={data.utilisation === null ? null : Math.round(data.utilisation * 1000) / 10}
          decimals={1}
          suffix="%"
          ring={data.utilisation ?? 0}
          note={
            data.utilisation === null
              ? 'Set opening hours to measure it'
              : `${Math.round(data.bookedMinutes / 60)} h booked of ${Math.round(data.openMinutes / 60)} h open × ${data.ports} port${data.ports === 1 ? '' : 's'}`
          }
        />
        <BizKpi icon="bolt" label="Energy sold" value={data.energyKwh} decimals={1} suffix=" kWh" note={`${data.totals.served} charge${data.totals.served === 1 ? '' : 's'} served`} />
        <BizKpi
          icon="trend"
          label="Estimated revenue"
          value={data.revenue}
          suffix=" PKR"
          note={`PKR ${data.advances.toLocaleString('en-PK')} of it already paid as advances`}
        />
      </div>

      {empty ? (
        <p className="biz-muted m-0 rounded-[18px] border border-dashed border-ink/[.12] px-5 py-4 text-[14px]">
          No bookings in this period yet. These figures fill in as drivers book and charge.
        </p>
      ) : (
        <div className="grid gap-[18px] lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section aria-labelledby="peak-hours" className="card">
            <div className="chead">
              <div className="min-w-0">
                <h3 id="peak-hours" className="m-0 font-display text-[20px] font-normal text-ink">
                  Peak hours
                </h3>
                <p>
                  {topHours.length
                    ? `Busiest: ${topHours.map((item) => hourLabel(item.hour)).join(', ')}`
                    : 'When bookings start'}
                </p>
              </div>
            </div>
            <div className="cbody">
              <ol className="m-0 grid h-[160px] list-none grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-[3px] p-0" aria-label="Bookings by start hour">
                {data.byHour.map((count, hour) => (
                  <li key={hour} className="flex h-full flex-col justify-end" title={`${hourLabel(hour)}: ${count}`}>
                    <span className="sr-only">
                      {hourLabel(hour)}: {count}
                    </span>
                    <span
                      aria-hidden="true"
                      className={cn('block rounded-t-[4px]', count === peak && peak > 0 ? 'bg-volt shadow-[inset_0_0_0_1px_rgba(11,12,14,.15)]' : 'bg-ink/80')}
                      style={{ height: `${peak ? Math.max(count ? 6 : 2, (count / peak) * 100) : 2}%`, opacity: count ? 1 : 0.15 }}
                    />
                  </li>
                ))}
              </ol>
              <div aria-hidden="true" className="mt-2 grid grid-cols-[repeat(24,minmax(0,1fr))] font-mono text-[10px] text-muted">
                {data.byHour.map((_, hour) => (
                  <span key={hour} className="text-center">
                    {hour % 3 === 0 ? hourLabel(hour) : ''}
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section aria-labelledby="busy-days" className="card">
            <div className="chead">
              <div className="min-w-0">
                <h3 id="busy-days" className="m-0 font-display text-[20px] font-normal text-ink">
                  Busiest days
                </h3>
                <p>{dayPeak ? `${DAY_LABEL[busiestDay]} is your busiest day` : 'By day of the week'}</p>
              </div>
            </div>
            <ul className="cbody m-0 grid list-none gap-2">
              {WEEK_DAYS.map((day) => (
                <li key={day} className="grid grid-cols-[48px_minmax(0,1fr)_28px] items-center gap-2.5 text-[13px]">
                  <span className="font-semibold text-ink">{DAY_LABEL[day].slice(0, 3)}</span>
                  <span className="h-2.5 overflow-hidden rounded-full bg-ink/[.07]">
                    <span
                      className={cn('block h-full rounded-full', day === busiestDay && dayPeak ? 'bg-volt' : 'bg-ink/70')}
                      style={{ width: `${dayPeak ? (data.byWeekday[day] / dayPeak) * 100 : 0}%` }}
                    />
                  </span>
                  <span className="text-right font-mono text-muted">{data.byWeekday[day]}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </section>
  )
}
