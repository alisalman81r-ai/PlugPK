// src/components/station/BookingPanel.tsx
'use client'

import { CalendarCheck, Car, Check, CheckCircle2, Clock, Copy, Loader2, Zap } from '@/components/ui/icons'
import Link from 'next/link'
import * as React from 'react'

import { DocumentPicker } from '@/components/business/application/DocumentPicker'
import { MyCarHint } from '@/components/tools/MyCarHint'
import { Button } from '@/components/ui'
import { LiveStatusPill } from '@/components/ui/LiveStatusPill'
import { ThemedSelect } from '@/components/ui/ThemedSelect'
import {
  bookableDates,
  formatClock,
  formatDateLabel,
  formatSpan,
  HANDOVER_MINUTES,
  PAYOUT_METHOD_LABEL,
  planCharge,
  planTimedCharge,
  TIMED_OPTIONS,
  type BookingCar,
  type ChargePlan,
  type HostSettingsView,
  type PayoutAccountView,
} from '@/lib/charger-host'
import { describePolicy, type BookingPolicyValues } from '@/lib/booking-policy'
import { billFor, DEFAULT_PRICING, priceAt, type PricingExtras } from '@/lib/pricing'
import { createBooking, getAvailability, type Availability, type BookableCharger } from '@/lib/db/host-actions'
import { formatPkr } from '@/lib/listing-application'
import { useMyCar } from '@/hooks/useMyCar'
import { cn } from '@/lib/utils'

const FIELD =
  'h-12 w-full rounded-xl border-[1.5px] border-slate-200 bg-white px-4 text-ui text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-plug-blue-500 focus:shadow-focus'

const CUSTOM = '__custom__'
/** The car a driver picked last time, so a returning driver starts one step in. */
const CAR_MEMORY = 'plugpk:booking-car'

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = React.useState(false)
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        } catch {
          // Clipboard refused; the number is on screen to copy by hand.
        }
      }}
      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-ui-xs font-semibold text-plug-blue-600 hover:bg-plug-blue-50"
    >
      {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-slate-100 pt-5 first:border-t-0 first:pt-0">
      <p className="mb-3 flex items-center gap-2.5 text-sm font-bold text-slate-900">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-plug-blue-600 text-[11px] font-bold text-white">
          {number}
        </span>
        {title}
      </p>
      {children}
    </div>
  )
}

/** A percentage chosen with a slider, with the number beside it. */
function PercentSlider({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}) {
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between">
        <label htmlFor={id} className="text-ui-sm font-medium text-slate-600">
          {label}
        </label>
        <span className="font-mono text-lg font-bold text-slate-900">{value}%</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={5}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-plug-blue-600"
      />
    </div>
  )
}

/**
 * Book a partner's charger for exactly as long as your charge needs.
 *
 * The driver answers three things — which car, how full it is, how full they
 * want it — and the panel works out the time on each charger with the same
 * arithmetic as the charging calculator, plus a few minutes to plug in and
 * move off. Only start times where that whole stretch is free are offered;
 * a charger with more than one port can take overlapping bookings up to its
 * port count, never beyond. The server repeats every one of these checks.
 */
export function BookingPanel({
  venue,
  stationPath,
  listingName,
  settings,
  pricing = DEFAULT_PRICING,
  accounts,
  cars,
  policy,
}: {
  /** "business:<id>" for a partner listing, "station:<id>" for an operator station. */
  venue: string
  /** This page's path, to come back to after signing in. */
  stationPath: string
  listingName: string
  settings: HostSettingsView
  /** Time-of-day prices and the minimum charge, so the estimate matches the bill. */
  pricing?: PricingExtras
  accounts: PayoutAccountView[]
  cars: BookingCar[]
  /** The cancellation, grace and no-show rules a booking here is made under. */
  policy: BookingPolicyValues | null
}) {
  // Same day only: a driver books for the day they travel (BOOKING_DAYS_AHEAD).
  const dates = React.useMemo(() => bookableDates(), [])
  const [signedIn, setSignedIn] = React.useState<boolean | null>(null)

  // 1. Car
  const [carSlug, setCarSlug] = React.useState('')
  const [customBattery, setCustomBattery] = React.useState('')
  const [customName, setCustomName] = React.useState('')
  // 2. Charge — by charge level, or by a time the driver chooses
  const [mode, setMode] = React.useState<'charge' | 'time'>('charge')
  const [timedMinutes, setTimedMinutes] = React.useState<number>(60)
  const [fromPct, setFromPct] = React.useState(20)
  const [toPct, setToPct] = React.useState(80)
  // 3. Charger and day
  const [chargers, setChargers] = React.useState<BookableCharger[] | null>(null)
  const [listingMessage, setListingMessage] = React.useState<string | null>(null)
  const [chargerId, setChargerId] = React.useState('')
  const [date, setDate] = React.useState(dates[0] ?? '')
  // 4. Start
  const [starts, setStarts] = React.useState<Availability['starts'] | null>(null)
  /** Which charger, day and length `starts` was fetched for. */
  const [startsKey, setStartsKey] = React.useState('')
  const [loadingStarts, setLoadingStarts] = React.useState(false)
  const [start, setStart] = React.useState('')
  // 5. Payment
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? '')
  const [payerName, setPayerName] = React.useState('')
  const [reference, setReference] = React.useState('')
  const [receipt, setReceipt] = React.useState<File | undefined>()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [done, setDone] = React.useState<{ start: string; end: string } | null>(null)

  React.useEffect(() => {
    fetch('/api/me', { cache: 'no-store' })
      .then((response) => response.json())
      .then((body: { user: unknown }) => setSignedIn(Boolean(body.user)))
      .catch(() => setSignedIn(false))
  }, [])

  /*
    Which car to start with: the driver's own, from their garage; failing that,
    the one last booked with on this device; failing that, none. Decided once,
    and never over a car the driver has already picked here.
  */
  const myCar = useMyCar()
  const startedCar = React.useRef(false)
  React.useEffect(() => {
    if (myCar === undefined || startedCar.current) return
    startedCar.current = true
    if (myCar && cars.some((car) => car.slug === myCar.slug)) {
      setCarSlug((current) => current || myCar.slug)
      return
    }
    try {
      const remembered = window.localStorage.getItem(CAR_MEMORY)
      if (remembered && cars.some((car) => car.slug === remembered)) setCarSlug((current) => current || remembered)
    } catch {
      // Storage unavailable (private window): the driver picks the car again.
    }
  }, [myCar, cars])

  // The listing's chargers, once.
  React.useEffect(() => {
    getAvailability(venue, dates[0] ?? '')
      .then((result) => {
        if (!result.ok) {
          setListingMessage(result.message ?? 'This listing is not taking bookings.')
          setChargers([])
          return
        }
        setChargers(result.chargers)
      })
      .catch(() => setListingMessage('Could not load this listing’s chargers. Check your connection.'))
  }, [venue, dates])

  const car = cars.find((item) => item.slug === carSlug)
  const battery = carSlug === CUSTOM ? Number(customBattery) : (car?.batteryKwh ?? null)
  const carReady = carSlug === CUSTOM ? Number.isFinite(battery) && (battery as number) >= 5 && (battery as number) <= 250 : Boolean(car)

  /** This charge, timed on one charger. */
  const planFor = React.useCallback(
    (charger: BookableCharger): ChargePlan | null => {
      if (!carReady) return null
      if (mode === 'time') {
        return planTimedCharge({
          minutes: timedMinutes,
          batteryKwh: battery,
          acKw: carSlug === CUSTOM ? null : (car?.acKw ?? null),
          dcKw: carSlug === CUSTOM ? null : (car?.dcKw ?? null),
          connectorType: charger.connectorType,
          chargerKw: charger.maxPowerKw,
        })
      }
      return planCharge({
        batteryKwh: battery,
        acKw: carSlug === CUSTOM ? null : (car?.acKw ?? null),
        dcKw: carSlug === CUSTOM ? null : (car?.dcKw ?? null),
        connectorType: charger.connectorType,
        chargerKw: charger.maxPowerKw,
        fromPct,
        toPct,
      })
    },
    [battery, car, carReady, carSlug, fromPct, toPct, mode, timedMinutes],
  )

  // Pick the quickest working charger by default, and move off one that stops being usable.
  React.useEffect(() => {
    if (!chargers || !carReady) return
    const usable = chargers.filter((charger) => charger.bookable && planFor(charger)?.ok)
    if (usable.some((charger) => charger.id === chargerId)) return
    const quickest = usable
      .map((charger) => ({ charger, plan: planFor(charger) }))
      .sort((a, b) => (a.plan?.ok ? a.plan.minutes : 1e9) - (b.plan?.ok ? b.plan.minutes : 1e9))[0]
    setChargerId(quickest?.charger.id ?? '')
  }, [chargers, carReady, chargerId, planFor])

  const charger = chargers?.find((item) => item.id === chargerId)
  const plan = charger ? planFor(charger) : null
  const minutes = plan?.ok ? plan.minutes : null
  // The charger question is only asked when there is more than one to choose from.
  const dayStep = chargers && chargers.length > 1 && carReady ? 4 : 3

  // Start times that fit, refreshed whenever the day, charger or duration changes.
  React.useEffect(() => {
    setStart('')
    if (!chargerId || !minutes || !date) {
      setStarts(null)
      return
    }
    let cancelled = false
    setLoadingStarts(true)
    const key = `${chargerId}|${date}|${minutes}`
    const timer = window.setTimeout(() => {
      getAvailability(venue, date, { chargerId, minutes })
        .then((result) => {
          if (cancelled) return
          setStarts(result.ok ? result.starts : [])
          setStartsKey(key)
        })
        .catch(() => {
          if (cancelled) return
          setStarts([])
          setStartsKey(key)
        })
        .finally(() => {
          if (!cancelled) setLoadingStarts(false)
        })
    }, 250)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [venue, chargerId, date, minutes])

  /*
    The times on screen belong to one day, charger and length. The moment any
    of those changes, the list is stale — known during this render, before the
    effect above has even run — so it cannot be picked from, and a time picked
    from it never counts as chosen.
  */
  const startsStale = loadingStarts || startsKey !== `${chargerId}|${date}|${minutes}`
  const chosen = startsStale ? undefined : starts?.find((option) => option.start === start)
  const account = accounts.find((item) => item.id === accountId)
  // The price for the chosen day and start (a time-of-day price or a scheduled change), never under the minimum charge.
  const slotPrice = priceAt(settings.pricePerKwh, pricing, date, start || '12:00')
  const cost = plan?.ok ? billFor(plan.gridKwh, slotPrice, pricing) : null

  const chooseCar = (slug: string) => {
    setCarSlug(slug)
    try {
      if (slug && slug !== CUSTOM) window.localStorage.setItem(CAR_MEMORY, slug)
    } catch {
      // Not remembered; nothing else depends on it.
    }
  }

  const submit = async () => {
    setError(null)
    if (!charger || !plan?.ok || !chosen) return setError('Choose a start time.')
    if (!accountId) return setError('Choose the account you paid into.')
    if (!payerName.trim()) return setError('Enter the name on the account you paid from.')
    if (reference.trim().length < 4) return setError('Enter the transaction ID from your receipt.')
    if (!receipt) return setError('Upload your payment receipt.')

    const form = new FormData()
    form.set('venue', venue)
    form.set('chargerId', charger.id)
    form.set('date', date)
    form.set('start', chosen.start)
    if (mode === 'time') {
      form.set('mode', 'time')
      form.set('minutes', String(timedMinutes))
    } else {
      form.set('fromPct', String(fromPct))
      form.set('toPct', String(toPct))
    }
    if (carSlug === CUSTOM) {
      form.set('batteryKwh', customBattery)
      form.set('carName', customName)
    } else {
      form.set('carSlug', carSlug)
    }
    form.set('payoutAccountId', accountId)
    form.set('payerName', payerName)
    form.set('reference', reference)
    form.set('file', receipt)

    setBusy(true)
    try {
      const result = await createBooking(form)
      if (!result.ok) {
        setError(result.message ?? 'Could not book that time.')
        // Someone else got there first: show what is still free.
        if (result.message?.includes('moment ago')) {
          const fresh = await getAvailability(venue, date, { chargerId: charger.id, minutes: plan.minutes })
          setStarts(fresh.ok ? fresh.starts : [])
          setStartsKey(`${charger.id}|${date}|${plan.minutes}`)
          setStart('')
        }
        return
      }
      setDone({ start: chosen.start, end: chosen.end })
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  if (done) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6">
        <CheckCircle2 size={28} className="text-emerald-600" aria-hidden="true" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">Booking request sent</h3>
        <p className="mt-1 text-ui-sm text-slate-700">
          {formatDateLabel(date)}, {formatClock(done.start)} – {formatClock(done.end)} at {listingName}. The charger is held
          for you while the host checks your {formatPkr(settings.bookingFee)} advance, then they confirm it.
        </p>
        <Link href="/dashboard/bookings" className="mt-4 inline-flex text-ui-sm font-semibold text-plug-blue-700 hover:underline">
          Track it in My bookings →
        </Link>
      </div>
    )
  }

  if (listingMessage) {
    return <p className="rounded-2xl border border-slate-200 bg-white p-5 text-ui-sm text-slate-500">{listingMessage}</p>
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <p className="mb-6 text-ui-sm text-slate-600">
        Book a charger for today — pick your car and charge, and we show only the times that fit. A <strong className="text-slate-900">{formatPkr(settings.bookingFee)}</strong> advance
        holds it and comes off your bill.
      </p>

      <div className="flex flex-col gap-6">
        {/* ── Car ─────────────────────────── */}
        <Step number={1} title="Your car">
          <div className="relative">
            <Car size={18} className="pointer-events-none absolute left-4 top-1/2 z-10 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <ThemedSelect
              aria-label="Your car"
              value={carSlug}
              onChange={chooseCar}
              className="h-12 rounded-xl border-slate-200 pl-11 text-ui font-normal text-slate-900"
              wrapperClassName="w-full"
              options={[
                { value: '', label: 'Choose your car' },
                ...cars.map((item) => ({ value: item.slug, label: `${item.name} · ${item.batteryKwh} kWh` })),
                { value: CUSTOM, label: 'My car is not listed' },
              ]}
            />
          </div>
          {myCar && cars.some((item) => item.slug === myCar.slug) ? (
            <div className="mt-2">
              <MyCarHint car={myCar} selected={carSlug} onUse={chooseCar} />
            </div>
          ) : null}
          {carSlug === CUSTOM ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <input
                aria-label="Car name"
                maxLength={80}
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Car (e.g. Honda e:NS1)"
                className={FIELD}
              />
              <div className="relative">
                <input
                  aria-label="Battery size in kWh"
                  inputMode="decimal"
                  value={customBattery}
                  onChange={(e) => setCustomBattery(e.target.value.replace(/[^\d.]/g, '').slice(0, 5))}
                  placeholder="Battery size"
                  className={cn(FIELD, 'pr-14 font-mono')}
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-ui-sm font-semibold text-slate-400">kWh</span>
              </div>
            </div>
          ) : null}
        </Step>

        {/* ── Charge: a level by default, a set time if the driver prefers ── */}
        <Step number={2} title={mode === 'time' ? 'How long you need' : 'How much charge'}>
          {mode === 'time' ? (
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="How long">
              {TIMED_OPTIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={timedMinutes === value}
                  onClick={() => setTimedMinutes(value)}
                  className={cn(
                    'h-10 rounded-full border-[1.5px] px-4 font-mono text-ui-sm font-semibold transition-colors',
                    timedMinutes === value ? 'border-plug-blue-500 bg-plug-blue-50 text-plug-blue-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {formatSpan(value)}
                </button>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-6">
              <PercentSlider
                id="booking-from"
                label="Battery now"
                value={fromPct}
                min={0}
                max={toPct - 5}
                onChange={setFromPct}
              />
              <div>
                <p className="mb-1.5 text-ui-sm font-medium text-slate-600">Charge up to</p>
                <div className="flex gap-2" role="radiogroup" aria-label="Charge up to">
                  {[80, 90, 100].map((target) => (
                    <button
                      key={target}
                      type="button"
                      role="radio"
                      aria-checked={toPct === target}
                      onClick={() => {
                        setToPct(target)
                        if (fromPct >= target) setFromPct(target - 5)
                      }}
                      className={cn(
                        'h-10 rounded-full border-[1.5px] px-4 font-mono text-ui-sm font-semibold transition-colors',
                        toPct === target ? 'border-plug-blue-500 bg-plug-blue-50 text-plug-blue-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {target}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setMode(mode === 'time' ? 'charge' : 'time')}
            className="mt-3 text-ui-xs font-semibold text-plug-blue-700 hover:underline"
          >
            {mode === 'time' ? 'Book by charge level instead' : 'Book a set time instead'}
          </button>
        </Step>

        {/* ── Charger: only asked when there is a choice to make ── */}
        {chargers && chargers.length > 1 && carReady ? (
          <Step number={3} title="Charger">
            <div className="grid gap-2" role="radiogroup" aria-label="Charger">
              {chargers.map((item) => {
                const itemPlan = planFor(item)
                const usable = item.bookable && itemPlan?.ok
                const on = item.id === chargerId
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={!usable}
                    onClick={() => setChargerId(item.id)}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-xl border-[1.5px] px-4 py-3 text-left transition-colors',
                      on ? 'border-plug-blue-500 bg-plug-blue-50' : usable ? 'border-slate-200 hover:bg-slate-50' : 'cursor-not-allowed border-slate-100 bg-slate-50 opacity-60',
                    )}
                  >
                    <span className="min-w-0">
                      <span className="block text-ui-sm font-semibold text-slate-900">{item.label}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-ui-xs text-slate-500">
                        {item.ports} port{item.ports === 1 ? '' : 's'}
                        {item.live.status !== 'unknown' ? <LiveStatusPill status={item.live.status} size="sm" /> : null}
                        {!item.bookable ? <span>· cannot be booked right now</span> : null}
                      </span>
                    </span>
                    {item.bookable ? (
                      itemPlan?.ok ? (
                        <span className="flex items-center gap-1.5 font-mono text-ui-sm font-bold text-slate-900">
                          <Clock size={14} className="text-slate-400" aria-hidden="true" />
                          {formatSpan(itemPlan.minutes)}
                        </span>
                      ) : (
                        <span className="max-w-[14rem] text-right text-ui-xs text-amber-700">{itemPlan?.message}</span>
                      )
                    ) : null}
                  </button>
                )
              })}
            </div>
          </Step>
        ) : null}

        {/* ── The estimate, in one line ── */}
        {!chargers ? (
          <p className="flex items-center gap-2 text-ui-sm text-slate-500">
            <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Loading chargers…
          </p>
        ) : !carReady ? null : plan?.ok ? (
          <div className="rounded-xl bg-slate-50 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-ui-sm text-slate-600">
              {chargers.length === 1 && charger ? <span className="font-semibold text-slate-900">{charger.label}</span> : null}
              <span className="flex items-center gap-1.5">
                <Clock size={14} className="text-slate-400" aria-hidden="true" />
                Takes <b className="font-mono text-slate-900">{formatSpan(plan.minutes)}</b>
              </span>
              <span className="flex items-center gap-1.5">
                <Zap size={14} className="text-slate-400" aria-hidden="true" />
                <b className="font-mono text-slate-900">~{plan.energyKwh} kWh</b>
              </span>
              <span className="flex items-center gap-1.5">
                <CalendarCheck size={14} className="text-slate-400" aria-hidden="true" />
                {mode === 'time' ? 'Up to' : 'About'} <b className="font-mono text-slate-900">{cost ? formatPkr(cost) : '—'}</b>
              </span>
            </div>
            <p className="m-0 mt-1.5 text-ui-xs text-slate-400">
              {mode === 'time'
                ? `At most, at ${plan.powerKw} kW the whole time — you pay only for what the charger delivers.`
                : `Includes ${HANDOVER_MINUTES} minutes to plug in and move off.`}
            </p>
          </div>
        ) : chargers.length === 1 && chargers[0] ? (
          <p className="rounded-xl bg-amber-50 px-4 py-3 text-ui-sm text-amber-800">
            {chargers[0].bookable ? (planFor(chargers[0]) as { message?: string } | null)?.message : 'This charger cannot be booked right now.'}
          </p>
        ) : null}

        {/* ── Day and time ────────────────── */}
        <Step number={dayStep} title={`Pick a time today, ${formatDateLabel(date)}`}>
          {dates.length > 1 ? (
          <div className="scrollbar-hide -mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1">
            {dates.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={day === date}
                onClick={() => setDate(day)}
                className={cn(
                  'shrink-0 rounded-xl border-[1.5px] px-3 py-2 text-ui-sm font-semibold transition-colors',
                  day === date ? 'border-plug-blue-500 bg-plug-blue-50 text-plug-blue-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50',
                )}
              >
                {day === dates[0] ? 'Today' : formatDateLabel(day)}
              </button>
            ))}
          </div>
          ) : null}

          {!minutes ? (
            <p className="text-ui-sm text-slate-500">Choose your car to see free times.</p>
          ) : loadingStarts && !starts ? (
            <p className="flex items-center gap-2 text-ui-sm text-slate-500">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Finding free times…
            </p>
          ) : starts && starts.length === 0 ? (
            <p className="rounded-xl bg-amber-50 px-4 py-3 text-ui-sm text-amber-800">
              No free {formatSpan(minutes)} window left today. Try {mode === 'time' ? 'a shorter time' : 'a lower target'}{chargers && chargers.length > 1 ? ' or another charger' : ''}, or ask the station below.
            </p>
          ) : starts ? (
            <>
              {/* While the times for a new day, charger or length load, the old
                  ones stay visible but cannot be picked: a time from the old
                  list would book a different slot from the one shown. */}
              <div aria-busy={startsStale} className={cn('grid grid-cols-2 gap-2 sm:grid-cols-3', startsStale && 'pointer-events-none opacity-60')}>
                {starts.map((option) => {
                  const on = option.start === start
                  return (
                    <button
                      key={option.start}
                      type="button"
                      aria-pressed={on}
                      disabled={startsStale}
                      onClick={() => {
                        setStart(option.start)
                        setError(null)
                      }}
                      className={cn(
                        'rounded-lg border-[1.5px] px-3 py-2 text-left transition-colors',
                        on ? 'border-plug-blue-500 bg-plug-blue-600 text-white' : 'border-slate-200 text-slate-700 hover:border-plug-blue-300 hover:bg-plug-blue-50',
                      )}
                    >
                      <span className="block text-ui-sm font-semibold">
                        {formatClock(option.start)} – {formatClock(option.end)}
                      </span>
                      {charger && charger.ports > 1 ? (
                        <span className={cn('block text-[11px]', on ? 'text-white/80' : 'text-slate-400')}>
                          {option.portsLeft} of {charger.ports} ports free
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
              <p className="mt-2 text-ui-xs text-slate-400">Only times where your whole charge fits are shown.</p>
            </>
          ) : null}
        </Step>

        {/* A booking refused because the time was just taken clears the chosen
            time (the list is refreshed), and the message has to survive that. */}
        {error && !chosen ? (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        {/* ── 5. Pay and book ────────────────── */}
        {chosen && plan?.ok ? (
          signedIn === false ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
              <p className="text-ui-sm text-slate-600">
                Sign in to book {formatClock(chosen.start)} – {formatClock(chosen.end)} on {formatDateLabel(date)}.
              </p>
              <Link
                href={`/login?redirect=${encodeURIComponent(`${stationPath}#book`)}`}
                className="mt-3 inline-flex h-10 items-center rounded-xl bg-plug-blue-600 px-5 text-ui-sm font-semibold text-white hover:bg-plug-blue-700"
              >
                Sign in to book
              </Link>
            </div>
          ) : (
            <Step number={dayStep + 1} title={`Pay the ${formatPkr(settings.bookingFee)} advance and book`}>
              <p className="mb-3 text-ui-sm text-slate-500">Send it to the host, then tell us which account you paid.</p>
              <div className="mb-5 grid gap-3">
                {accounts.map((item) => (
                  <label
                    key={item.id}
                    className={cn(
                      'flex cursor-pointer gap-4 rounded-xl border-[1.5px] p-4 transition-colors',
                      item.id === accountId ? 'border-plug-blue-500 bg-plug-blue-50/50' : 'border-slate-200 hover:bg-slate-50',
                    )}
                  >
                    <input type="radio" name="payout" checked={item.id === accountId} onChange={() => setAccountId(item.id)} className="mt-1 accent-plug-blue-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-ui-sm font-semibold text-slate-900">
                        {item.method === 'bank' ? item.provider : PAYOUT_METHOD_LABEL[item.method]}
                      </span>
                      <span className="block text-ui-sm text-slate-600">{item.accountTitle}</span>
                      <span className="flex items-center gap-1 font-mono text-ui-sm text-slate-900">
                        {item.accountNumber}
                        <CopyButton value={item.accountNumber} label="account number" />
                      </span>
                      {item.iban ? (
                        <span className="flex items-center gap-1 font-mono text-ui-xs text-slate-500">
                          {item.iban}
                          <CopyButton value={item.iban} label="IBAN" />
                        </span>
                      ) : null}
                    </span>
                    {item.hasQr ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/api/payout-qr/${item.id}`} alt={`QR code for ${item.accountTitle}`} className="h-28 w-28 shrink-0 rounded-lg border border-slate-200 bg-white object-contain" />
                    ) : null}
                  </label>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="booking-payer" className="mb-2 block text-ui-sm font-medium text-slate-600">Name on your account</label>
                  <input id="booking-payer" maxLength={120} value={payerName} onChange={(e) => setPayerName(e.target.value)} className={FIELD} />
                </div>
                <div>
                  <label htmlFor="booking-reference" className="mb-2 block text-ui-sm font-medium text-slate-600">Transaction ID</label>
                  <input id="booking-reference" maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} className={cn(FIELD, 'font-mono')} />
                </div>
              </div>
              <div className="mt-4">
                <DocumentPicker id="booking-receipt" label="Payment receipt" required allowPdf file={receipt} onChange={setReceipt} hint="A screenshot of the confirmation, up to 4 MB" />
              </div>

              {policy ? (
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="m-0 text-ui-sm font-semibold text-slate-900">Before you book</p>
                  <ul className="mb-0 mt-1.5 grid gap-1 pl-5 text-ui-xs leading-relaxed text-slate-600">
                    {describePolicy(policy).map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {error ? <p role="alert" className="mt-4 text-sm text-red-600">{error}</p> : null}
              <Button fullWidth size="lg" className="mt-5 h-12" isLoading={busy} onClick={submit} disabled={signedIn === null}>
                <CalendarCheck size={18} aria-hidden="true" />
                Book {formatClock(chosen.start)} – {formatClock(chosen.end)}, {formatDateLabel(date)}
              </Button>
              <p className="mt-2 text-center text-ui-xs text-slate-400">
                {account ? `Paying ${account.accountTitle}. ` : ''}The host confirms once they see your advance.
              </p>
            </Step>
          )
        ) : null}
      </div>
    </div>
  )
}
