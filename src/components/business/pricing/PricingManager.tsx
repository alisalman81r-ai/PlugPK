// src/components/business/pricing/PricingManager.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { AdmIcon } from '@/components/admin/admin-icons'
import { FieldSelect, Fld, FormError, IN } from '@/components/admin/network-kit'
import { formatClock, karachiNow } from '@/lib/charger-host'
import { savePricing } from '@/lib/db/pricing-actions'
import { billFor, GRACE_OPTIONS, MAX_TIME_PRICES, SAMPLE_KWH, type PricingExtras, type TimePrice } from '@/lib/pricing'
import { cn } from '@/lib/utils'

import { FormOk, Toggle } from '../host/biz-kit'

/**
 * The Pricing page: the price per kWh and booking advance, prices for times
 * of day, a minimum charge, an overstay fee, and a price change scheduled for
 * a day — with a preview in the words drivers read. Saved through one server
 * action that checks the Pricing permission.
 */


function MoneyInput({ id, value, onChange, placeholder, max = 6, disabled }: { id: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number; disabled?: boolean }) {
  return (
    <span className="relative block">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-muted">PKR</span>
      <input
        id={id}
        inputMode="numeric"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, max))}
        placeholder={placeholder}
        className={cn(IN, 'pl-[52px] font-mono')}
      />
    </span>
  )
}

const num = (value: string) => (value.trim() ? Number(value) : null)
const rs = (value: number) => `Rs ${value.toLocaleString('en-PK')}`

function Line({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2">
      <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ink/40" />
      <span>{children}</span>
    </li>
  )
}

/** "3:25 pm" for minutes past a 3:00 pm booking end. */
const afterThree = (minutes: number) => `3:${String(minutes).padStart(2, '0')} pm`

/**
 * Plain-language examples under the minimum charge and overstay fields, worked
 * out with the owner's own numbers as they type (sample numbers while empty),
 * so what each box does is clear without reading a rule.
 */
function FeesExplainer({ minimum, idle, grace }: { minimum: number | null; idle: number | null; grace: number }) {
  const min = minimum && minimum > 0 ? minimum : 300
  const fee = idle && idle > 0 ? idle : 10
  const small = Math.max(1, Math.round(min * 0.4))
  const large = min * 2 + 100
  const late = 15

  return (
    <div className="grid gap-4 rounded-[16px] border border-ink/[.08] bg-paper p-4 text-[13.5px] leading-relaxed text-ink/80 sm:grid-cols-2">
      <div>
        <p className="m-0 font-semibold text-ink">
          How the minimum charge works {minimum && minimum > 0 ? '(with your number)' : '(example: Rs 300)'}
        </p>
        <p className="m-0 mt-1">
          A driver books your charger for a whole slot, so nobody else can use it, but charges only a little. The minimum
          charge makes sure that slot is still worth it for you.
        </p>
        <ul className="m-0 mt-2 grid list-none gap-1 p-0">
          <Line>
            Charging comes to {rs(small)}: the driver pays <b className="text-ink">{rs(min)}</b>, your minimum.
          </Line>
          <Line>
            Charging comes to {rs(large)}: the driver pays <b className="text-ink">{rs(large)}</b>. The minimum does not
            matter once the bill is higher.
          </Line>
        </ul>
        <p className="m-0 mt-2 text-ink/60">Like a restaurant&apos;s minimum order. Empty means no minimum: drivers pay only for what they charge.</p>
      </div>

      <div>
        <p className="m-0 font-semibold text-ink">
          How the overstay fee works {idle && idle > 0 ? '(with your numbers)' : '(example: Rs 10 a minute)'}
        </p>
        <p className="m-0 mt-1">
          When a booking&apos;s time is over, the next driver may be waiting. This fee is for a car that stays plugged in
          after its time.
        </p>
        <ul className="m-0 mt-2 grid list-none gap-1 p-0">
          <Line>
            Booking ends at 3:00 pm and the car leaves by {afterThree(grace)}: <b className="text-ink">no fee</b>
            {grace > 0 ? ` (${grace} free minutes of grace).` : '.'}
          </Line>
          <Line>
            The car leaves at {afterThree(grace + late)}: {late} minutes over, {late} × {rs(fee)} ={' '}
            <b className="text-ink">{rs(late * fee)}</b> added to the bill.
          </Line>
        </ul>
        <p className="m-0 mt-2 text-ink/60">Empty means no overstay fee, however long the car stays.</p>
      </div>
    </div>
  )
}

export function PricingManager({
  businessId,
  pricePerKwh,
  bookingFee,
  extras,
}: {
  businessId: string
  pricePerKwh: number | null
  bookingFee: number
  extras: PricingExtras
}) {
  const router = useRouter()
  const tomorrow = new Date(Date.parse(`${karachiNow().date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
  const [price, setPrice] = React.useState(pricePerKwh?.toString() ?? '')
  const [fee, setFee] = React.useState(bookingFee ? String(bookingFee) : '')
  const [minimum, setMinimum] = React.useState(extras.minimumCharge ? String(extras.minimumCharge) : '')
  const [idle, setIdle] = React.useState(extras.idleFeePerMinute ? String(extras.idleFeePerMinute) : '')
  const [grace, setGrace] = React.useState(extras.idleGraceMinutes)
  const [windows, setWindows] = React.useState<TimePrice[]>(extras.timePrices)
  const [scheduled, setScheduled] = React.useState(extras.nextPricePerKwh !== null)
  const [nextPrice, setNextPrice] = React.useState(extras.nextPricePerKwh?.toString() ?? '')
  const [nextFrom, setNextFrom] = React.useState(extras.nextPriceFrom ?? tomorrow)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState<string | null>(null)

  const setWindow = (index: number, patch: Partial<TimePrice>) =>
    setWindows((current) => current.map((item, i) => (i === index ? { ...item, ...patch } : item)))

  const save = async () => {
    setBusy(true)
    setError(null)
    setDone(null)
    try {
      const result = await savePricing(businessId, {
        pricePerKwh: num(price),
        bookingFee: num(fee) ?? 0,
        minimumCharge: num(minimum) ?? 0,
        idleFeePerMinute: num(idle) ?? 0,
        idleGraceMinutes: grace,
        timePrices: windows,
        nextPricePerKwh: scheduled ? num(nextPrice) : null,
        nextPriceFrom: scheduled ? nextFrom : null,
      })
      if (!result.ok) {
        setError(result.message ?? 'Could not save the prices.')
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

  const base = num(price)
  // The minimum charge applies to booked charging only.
  const sample = billFor(SAMPLE_KWH, base, { minimumCharge: BOOKINGS_LIVE ? (num(minimum) ?? 0) : 0 })

  return (
    <div className="grid max-w-[1240px] items-start gap-[18px] xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid min-w-0 gap-[18px]">
        <section aria-labelledby="base-price" className="card">
          <div className="chead">
            <div className="min-w-0">
              <h2 id="base-price">Price per unit</h2>
              <p>
                {BOOKINGS_LIVE
                  ? 'What a kWh costs, and the advance a driver pays to book. The advance is deducted from the bill.'
                  : 'What a kWh costs, shown on your listing.'}
              </p>
            </div>
          </div>
          <div className="cbody grid gap-4 sm:grid-cols-2">
            <Fld label="Price per unit (kWh)" htmlFor="pr-price" hint="Leave empty to not publish a price.">
              <MoneyInput id="pr-price" value={price} onChange={setPrice} placeholder="70" max={3} />
            </Fld>
            {BOOKINGS_LIVE ? (
              <Fld label="Booking advance" htmlFor="pr-fee" hint="Paid to book a slot.">
                <MoneyInput id="pr-fee" value={fee} onChange={setFee} placeholder="500" max={5} />
              </Fld>
            ) : null}
          </div>
        </section>

        <section aria-labelledby="time-prices" className="card">
          <div className="chead">
            <div className="min-w-0">
              <h2 id="time-prices">Prices by time of day</h2>
              <p>A different price for part of the day, like an evening peak. Outside these times the price per unit applies.</p>
            </div>
          </div>
          <div className="cbody grid gap-3">
            {windows.length === 0 ? <p className="biz-muted m-0">One price all day.</p> : null}
            {windows.map((window, index) => (
              <div key={index} className="grid items-end gap-3 rounded-[16px] border border-ink/[.08] bg-paper p-3.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                <Fld label="Name" htmlFor={`tw-label-${index}`}>
                  <input id={`tw-label-${index}`} className={IN} maxLength={40} value={window.label} onChange={(e) => setWindow(index, { label: e.target.value })} placeholder="Evening peak" />
                </Fld>
                <Fld label="From" htmlFor={`tw-from-${index}`}>
                  <input id={`tw-from-${index}`} type="time" className={cn(IN, 'px-3 font-mono')} value={window.from} onChange={(e) => setWindow(index, { from: e.target.value })} />
                </Fld>
                <Fld label="Until" htmlFor={`tw-to-${index}`}>
                  <input id={`tw-to-${index}`} type="time" className={cn(IN, 'px-3 font-mono')} value={window.to} onChange={(e) => setWindow(index, { to: e.target.value })} />
                </Fld>
                <Fld label="Price per unit" htmlFor={`tw-price-${index}`}>
                  <MoneyInput
                    id={`tw-price-${index}`}
                    value={window.pricePerKwh ? String(window.pricePerKwh) : ''}
                    onChange={(v) => setWindow(index, { pricePerKwh: Number(v) || 0 })}
                    max={3}
                  />
                </Fld>
                <button
                  type="button"
                  className="btn btn--line btn--sm mb-1"
                  onClick={() => setWindows((current) => current.filter((_, i) => i !== index))}
                  aria-label={`Remove ${window.label || 'this time price'}`}
                >
                  <AdmIcon name="trash" />
                </button>
              </div>
            ))}
            {windows.length < MAX_TIME_PRICES ? (
              <div>
                <button
                  type="button"
                  className="btn btn--line btn--sm"
                  onClick={() => setWindows((current) => [...current, { label: current.length ? '' : 'Evening peak', from: '18:00', to: '22:00', pricePerKwh: (base ?? 70) + 15 }])}
                >
                  <AdmIcon name="plus" />
                  Add a time price
                </button>
              </div>
            ) : null}
          </div>
        </section>

        {/* Both fees apply to booked charging only. */}
        <section aria-labelledby="fees" className="card" hidden={!BOOKINGS_LIVE}>
          <div className="chead">
            <div className="min-w-0">
              <h2 id="fees">Minimum charge and overstay</h2>
              <p>
                Two optional extra charges that protect your time: one for drivers who book a slot but charge very little,
                and one for drivers who stay plugged in after their time is up. Leave a box empty if you don&apos;t want it.
              </p>
            </div>
          </div>
          <div className="cbody grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Fld label="Minimum charge" htmlFor="pr-min" hint="If a driver's bill comes to less than this, they pay this amount instead.">
                <MoneyInput id="pr-min" value={minimum} onChange={setMinimum} placeholder="0" max={5} />
              </Fld>
              <Fld label="Overstay fee, per minute" htmlFor="pr-idle" hint="Charged for every minute the car stays plugged in after the booking ends.">
                <MoneyInput id="pr-idle" value={idle} onChange={setIdle} placeholder="0" max={3} />
              </Fld>
              <Fld label="Grace before it starts" htmlFor="pr-grace" hint="Free minutes after the booking ends, before the overstay fee starts.">
                <FieldSelect id="pr-grace" value={grace} onChange={(e) => setGrace(Number(e.target.value))}>
                  {GRACE_OPTIONS.map((minutes) => (
                    <option key={minutes} value={minutes}>
                      {minutes === 0 ? 'No grace' : `${minutes} minutes`}
                    </option>
                  ))}
                </FieldSelect>
              </Fld>
            </div>
            <FeesExplainer minimum={num(minimum)} idle={num(idle)} grace={grace} />
          </div>
        </section>

        <section aria-labelledby="scheduled" className="card">
          <div className="chead">
            <div className="min-w-0">
              <h2 id="scheduled">Scheduled price change</h2>
              <p>Set a new price per unit now and choose the day it starts. Until then, drivers see it coming.</p>
            </div>
            <Toggle checked={scheduled} onChange={setScheduled} label="Schedule a price change" />
          </div>
          {scheduled ? (
            <div className="cbody grid gap-4 sm:grid-cols-2">
              <Fld label="New price per unit" htmlFor="pr-next">
                <MoneyInput id="pr-next" value={nextPrice} onChange={setNextPrice} placeholder="85" max={3} />
              </Fld>
              <Fld label="Starts on" htmlFor="pr-next-from">
                <input id="pr-next-from" type="date" min={tomorrow} className={cn(IN, 'font-mono')} value={nextFrom} onChange={(e) => setNextFrom(e.target.value)} />
              </Fld>
            </div>
          ) : null}
        </section>

        {error ? <FormError>{error}</FormError> : null}
        {done ? <FormOk>{done}</FormOk> : null}
        <div>
          <button type="button" className="btn btn--ink" onClick={save} disabled={busy}>
            {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="check" />}
            Save prices
          </button>
        </div>
      </div>

      {/* What drivers read on the listing. */}
      <aside aria-label="What drivers see" className="rounded-[22px] bg-ink p-6 text-white xl:sticky xl:top-24">
        <p className="m-0 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-volt">What drivers see</p>
        <p className="m-0 mt-3 font-mono text-[32px] font-semibold leading-none">
          {base ? (
            <>
              <span className="text-volt">PKR</span> {base.toLocaleString('en-PK')}
              <span className="ml-1.5 text-[14px] font-medium text-white/60">/ kWh</span>
            </>
          ) : (
            <span className="text-[20px] text-white/60">No price published</span>
          )}
        </p>
        <ul className="m-0 mt-4 grid list-none gap-2 p-0 text-[14px] text-white/80">
          {windows
            .filter((w) => w.pricePerKwh > 0)
            .map((w, i) => (
              <li key={i} className="flex justify-between gap-3">
                <span>{w.label || 'Time price'} · {formatClock(w.from)}–{formatClock(w.to)}</span>
                <b className="font-mono text-white">{rs(w.pricePerKwh)}</b>
              </li>
            ))}
          {BOOKINGS_LIVE && num(minimum) ? (
            <li className="flex justify-between gap-3">
              <span>Minimum charge</span>
              <b className="font-mono text-white">{rs(num(minimum)!)}</b>
            </li>
          ) : null}
          {BOOKINGS_LIVE && num(idle) ? (
            <li className="flex justify-between gap-3">
              <span>Overstay, after {grace} min</span>
              <b className="font-mono text-white">{rs(num(idle)!)}/min</b>
            </li>
          ) : null}
          {BOOKINGS_LIVE && num(fee) ? (
            <li className="flex justify-between gap-3">
              <span>Booking advance</span>
              <b className="font-mono text-white">{rs(num(fee)!)}</b>
            </li>
          ) : null}
          {scheduled && num(nextPrice) ? (
            <li className="mt-1 rounded-xl bg-white/[0.07] px-3 py-2 text-[13px]">
              From {nextFrom}: <b className="font-mono text-volt">{rs(num(nextPrice)!)}</b> per kWh
            </li>
          ) : null}
        </ul>
        {sample !== null ? (
          <p className="m-0 mt-5 border-t border-white/10 pt-4 text-[13px] text-white/60">
            Example: {SAMPLE_KWH} kWh at the standard price comes to <b className="font-mono text-white">{rs(sample)}</b>.
          </p>
        ) : null}
      </aside>
    </div>
  )
}
