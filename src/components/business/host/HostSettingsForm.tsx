// src/components/business/host/HostSettingsForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, FieldSelect, Fld, FormError, Ico, IN } from '@/components/admin/network-kit'
import {
  describePolicy,
  mergePolicy,
  POLICY_KEYS,
  POLICY_LIMITS,
  POLICY_PRESETS,
  PRESET_KEYS,
  presetOf,
  type BookingPolicyValues,
  type PolicyKey,
  type PolicyPreset,
} from '@/lib/booking-policy'
import {
  BUFFER_OPTIONS,
  DAYS_AHEAD_OPTIONS,
  formatClock,
  formatMinutes,
  MAX_LENGTH_OPTIONS,
  NOTICE_OPTIONS,
  START_STEPS,
  startStep,
  startTimes,
  type HostSettingsView,
} from '@/lib/charger-host'
import { saveHostSettings, saveStationBookingSettings } from '@/lib/db/host-actions'
import { formatPkr } from '@/lib/listing-application'
import { cn } from '@/lib/utils'

import { Collapse, FormOk, Reveal, Toggle } from './biz-kit'

/** An .in with a PKR prefix. */
function MoneyInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className="relative block">
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-xs font-semibold text-muted">
        PKR
      </span>
      <input {...props} className={cn(IN, 'pl-[52px] font-mono')} />
    </span>
  )
}

/**
 * What the host charges and when they take bookings. The preview line under
 * the form says, in the driver's words, what this will look like on the
 * listing — so a host sees the effect of "90 minutes, 9 to 9" before saving.
 */
export function HostSettingsForm({
  businessId,
  stationId,
  initial,
  hasPayoutAccount,
  platformPolicy,
  editable = { pricing: true, slots: true, schedule: true },
  weeklyHoursHref,
  pricingHref,
  payoutsHref,
}: {
  /** A partner listing, saved by its owner… */
  businessId?: string
  /** …or an operator station, saved by the plugpk team. */
  stationId?: string
  initial: HostSettingsView
  hasPayoutAccount: boolean
  /** The Super Admin's default rules, which this listing can change. */
  platformPolicy: BookingPolicyValues
  /**
   * Which parts this account may change — an operator may have been given
   * some and not others (team-permissions.ts). The server checks the same
   * thing; this only stops a field looking editable when saving it would fail.
   */
  editable?: { pricing: boolean; slots: boolean; schedule: boolean }
  /**
   * Where the listing has a week set on the Opening hours page, bookings follow
   * that instead of the single window below — this is the link to it.
   */
  weeklyHoursHref?: string
  /** A partner listing's Pricing page; the price and advance are edited there instead. */
  pricingHref?: string
  /** The Payout accounts page, for the owner (it is not in the sidebar). */
  payoutsHref?: string
}) {
  const router = useRouter()
  const [price, setPrice] = React.useState(initial.pricePerKwh?.toString() ?? '')
  const [enabled, setEnabled] = React.useState(initial.bookingEnabled)
  const [fee, setFee] = React.useState(initial.bookingFee ? String(initial.bookingFee) : '')
  const [slotMinutes, setSlotMinutes] = React.useState(startStep(initial))
  const [openTime, setOpenTime] = React.useState(initial.openTime)
  const [closeTime, setCloseTime] = React.useState(initial.closeTime)
  const [rules, setRules] = React.useState<Record<PolicyKey, string>>(
    () => Object.fromEntries(POLICY_KEYS.map((key) => [key, initial.overrides?.[key] == null ? '' : String(initial.overrides[key])])) as Record<PolicyKey, string>,
  )
  const [bufferMinutes, setBufferMinutes] = React.useState(initial.bufferMinutes)
  // Same day only for every listing; not the host's choice.
  const daysAhead = DAYS_AHEAD_OPTIONS[0]
  // A notice saved before bookings became same-day (a whole day) no longer applies.
  const [minNoticeMinutes, setMinNoticeMinutes] = React.useState(
    (NOTICE_OPTIONS as readonly number[]).includes(initial.minNoticeMinutes) ? initial.minNoticeMinutes : 0,
  )
  const [maxBookingMinutes, setMaxBookingMinutes] = React.useState(initial.maxBookingMinutes)
  const [busy, setBusy] = React.useState(false)
  const effective = mergePolicy(
    platformPolicy,
    Object.fromEntries(POLICY_KEYS.map((key) => [key, rules[key] === '' ? null : Number(rules[key])])),
  )
  const [message, setMessage] = React.useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  // Which one-tap rule set the numbers match; null when set by hand under More options.
  const preset = presetOf(Object.fromEntries(POLICY_KEYS.map((key) => [key, rules[key] === '' ? null : Number(rules[key])])))
  const applyPreset = (key: PolicyPreset) =>
    setRules((current) => {
      const next = { ...current }
      for (const k of PRESET_KEYS) next[k] = POLICY_PRESETS[key].values[k] == null ? '' : String(POLICY_PRESETS[key].values[k])
      return next
    })

  const starts = startTimes({ openTime, closeTime, slotMinutes })
  const locked = [
    !editable.pricing && 'the price and advance',
    !editable.slots && 'the booking rules',
    !editable.schedule && 'the hours',
  ].filter((part): part is string => Boolean(part))

  const save = async () => {
    setBusy(true)
    setMessage(null)
    try {
      const input = {
        pricePerKwh: price.trim() ? Number(price) : null,
        bookingEnabled: enabled,
        bookingFee: fee.trim() ? Number(fee) : 0,
        slotMinutes,
        openTime,
        closeTime,
        overrides: Object.fromEntries(POLICY_KEYS.map((key) => [key, rules[key] === '' ? null : Number(rules[key])])),
        bufferMinutes,
        daysAhead,
        minNoticeMinutes,
        maxBookingMinutes,
      }
      const result = stationId
        ? await saveStationBookingSettings(stationId, input)
        : await saveHostSettings(businessId ?? '', input)
      if (!result.ok) {
        setMessage({ tone: 'error', text: result.message ?? 'Could not save.' })
        return
      }
      setMessage({ tone: 'ok', text: stationId ? 'Saved. The station page shows the new details.' : 'Saved. Your listing shows the new details.' })
      router.refresh()
    } catch {
      setMessage({ tone: 'error', text: 'Could not reach plugpk. Check your connection and try again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-[18px]">
      {pricingHref ? (
        // A partner listing prices on its own page; this form keeps the booking rules.
        <p className="m-0 flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-ink/[.09] bg-white px-4 py-3 text-[14px] text-ink">
          <span>
            <b className="font-mono">{price ? `PKR ${Number(price).toLocaleString('en-PK')}` : 'No price'}</b>
            <span className="text-muted"> per kWh{fee ? ` · PKR ${Number(fee).toLocaleString('en-PK')} advance` : ''}</span>
          </span>
          <a href={pricingHref} className="text-[13px] font-semibold text-ink underline underline-offset-2">
            Change on Pricing
          </a>
        </p>
      ) : (
        <Fld label="Price per unit (kWh)" htmlFor="host-price" hint="Shown on your listing. Leave empty to not publish a price.">
          <MoneyInput
            id="host-price"
            inputMode="numeric"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/\D/g, '').slice(0, 3))}
            placeholder="70"
            disabled={!editable.pricing}
          />
        </Fld>
      )}

      <div
        className={cn(
          'rounded-[18px] border p-[18px] transition-[background-color,border-color] duration-300',
          enabled ? 'border-ink/[.09] bg-paper' : 'border-dashed border-ink/[.12] bg-transparent',
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <label htmlFor="host-enabled" className="min-w-0 cursor-pointer">
            <span className="block font-display text-lg font-normal leading-tight text-ink">Take bookings</span>
            <span className="mt-1 block text-[13px] leading-snug text-muted">
              {stationId
                ? 'Drivers book a time for the same day by paying an advance to plugpk. Your team confirms each booking under Super Admin › Bookings.'
                : 'Drivers book a time for the same day by paying an advance.'}
            </span>
          </label>
          <Toggle id="host-enabled" checked={enabled} onChange={setEnabled} label="Take bookings" disabled={!editable.slots} />
        </div>

        {enabled && !hasPayoutAccount ? (
          <Reveal>
            <p className="mb-0 mt-4 flex items-start gap-2 rounded-xl border border-[rgba(255,176,32,.35)] bg-[rgba(255,176,32,.13)] px-3.5 py-2.5 text-[13px] text-[#6b4b00] [&_svg]:mt-px [&_svg]:h-4 [&_svg]:w-4 [&_svg]:text-[#8a5a00]">
              <Ico name="alert" />
              {stationId ? (
                'No plugpk payment account is set (PAYMENT_* in the environment), so drivers would have nowhere to pay the advance.'
              ) : payoutsHref ? (
                <span>
                  <a href={payoutsHref} className="font-semibold underline">
                    Add a payout account
                  </a>{' '}
                  first — that is where drivers send the advance.
                </span>
              ) : (
                'The owner needs to add a payout account first — that is where drivers send the advance.'
              )}
            </p>
          </Reveal>
        ) : null}

        <Collapse open={enabled}>
          <div className="mt-[18px] grid gap-[18px]">
            {pricingHref ? null : (
              <Fld label="Booking advance" htmlFor="host-fee" hint="Paid to book, then deducted from the charging bill.">
                <MoneyInput
                  id="host-fee"
                  inputMode="numeric"
                  value={fee}
                  onChange={(e) => setFee(e.target.value.replace(/\D/g, '').slice(0, 5))}
                  placeholder="500"
                  disabled={!editable.pricing}
                />
              </Fld>
            )}

            {/* 1. When: the hours, or the week set on Opening hours. */}
            {weeklyHoursHref ? (
              <p className="m-0 flex items-start gap-2 rounded-[14px] border border-ink/[.09] bg-white px-4 py-3 text-[13.5px] text-muted [&_svg]:mt-px [&_svg]:h-4 [&_svg]:w-4 [&_svg]:flex-none">
                <Ico name="clock" />
                <span>
                  Bookings follow your weekly hours, day by day.{' '}
                  <a href={weeklyHoursHref} className="font-semibold text-ink underline underline-offset-2">
                    Change them on Opening hours
                  </a>
                  .
                </span>
              </p>
            ) : (
              <div className="grid gap-2">
                <div className="grid grid-cols-2 gap-3.5">
                  <Fld label="Bookings from" htmlFor="host-open">
                    <input id="host-open" type="time" step={1800} value={openTime} onChange={(e) => setOpenTime(e.target.value)} disabled={!editable.schedule} className={cn(IN, 'px-3 font-mono')} />
                  </Fld>
                  <Fld label="Last car leaves by" htmlFor="host-close">
                    <input id="host-close" type="time" step={1800} value={closeTime} onChange={(e) => setCloseTime(e.target.value)} disabled={!editable.schedule} className={cn(IN, 'px-3 font-mono')} />
                  </Fld>
                </div>
                <p className={cn('m-0 text-[12.5px] leading-snug', starts.length > 0 ? 'text-muted' : 'font-semibold text-[#b23b0d]')}>
                  {starts.length > 0
                    ? `Open ${formatClock(openTime)} – ${formatClock(closeTime)} · ${starts.length} start time${starts.length === 1 ? '' : 's'} a day.`
                    : 'The last car must leave after bookings open.'}
                </p>
              </div>
            )}


            {/* 3. Cancellation: one tap instead of five numbers. */}
            <div role="radiogroup" aria-labelledby="host-policy-label" className="grid gap-2">
              <span id="host-policy-label" className="text-[13px] font-semibold text-ink">
                Cancellation rules
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(POLICY_PRESETS) as PolicyPreset[]).map((key) => {
                  const on = preset === key
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      disabled={!editable.slots}
                      onClick={() => applyPreset(key)}
                      title={POLICY_PRESETS[key].hint}
                      className={cn(
                        'h-11 min-w-0 rounded-[12px] border-[1.5px] px-2 text-[13.5px] font-semibold transition-colors disabled:cursor-not-allowed',
                        on ? 'border-ink bg-ink text-white' : 'border-ink/[.12] bg-white text-ink hover:border-ink/30',
                      )}
                    >
                      {POLICY_PRESETS[key].label}
                    </button>
                  )
                })}
              </div>
              <ul className="m-0 grid gap-1 rounded-[12px] bg-white p-3 pl-7 text-[12.5px] leading-snug text-ink/80">
                {describePolicy(effective)
                  .slice(0, 2)
                  .map((line) => (
                    <li key={line}>{line}</li>
                  ))}
              </ul>
              {preset === null ? <p className="m-0 text-[12px] text-muted">Your own numbers are set under More options.</p> : null}
            </div>

            {/* Everything else, closed: the defaults suit most chargers. */}
            <details className="group rounded-[14px] border border-ink/[.09] bg-white">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-[14px] font-semibold text-ink [&::-webkit-details-marker]:hidden">
                <span>More options</span>
                <span aria-hidden="true" className="text-muted transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>
              <div className="grid gap-3.5 border-t border-ink/[.07] p-4">
                <div className="grid gap-3.5">
                  <Fld label="Start times every" htmlFor="host-slot">
                    <FieldSelect id="host-slot" value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))} disabled={!editable.slots}>
                      {START_STEPS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatMinutes(minutes)}
                        </option>
                      ))}
                    </FieldSelect>
                  </Fld>
                  <Fld label="Longest booking" htmlFor="host-max">
                    <FieldSelect id="host-max" value={maxBookingMinutes} onChange={(e) => setMaxBookingMinutes(Number(e.target.value))} disabled={!editable.slots}>
                      {MAX_LENGTH_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatMinutes(minutes)}
                        </option>
                      ))}
                    </FieldSelect>
                  </Fld>
                  <Fld label="Gap between cars" htmlFor="host-buffer">
                    <FieldSelect id="host-buffer" value={bufferMinutes} onChange={(e) => setBufferMinutes(Number(e.target.value))} disabled={!editable.slots}>
                      {BUFFER_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {formatMinutes(minutes)}
                        </option>
                      ))}
                    </FieldSelect>
                  </Fld>
                  <Fld label="Latest a driver can book" htmlFor="host-notice">
                    <FieldSelect id="host-notice" value={minNoticeMinutes} onChange={(e) => setMinNoticeMinutes(Number(e.target.value))} disabled={!editable.slots}>
                      {NOTICE_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes === 0 ? 'Up to the last minute' : `${formatMinutes(minutes)} before`}
                        </option>
                      ))}
                    </FieldSelect>
                  </Fld>
                </div>

                <p className="m-0 mt-1 text-[13px] font-semibold text-ink">Exact cancellation numbers</p>
                <div className="grid gap-3.5">
                  {POLICY_KEYS.map((key) => {
                    const limit = POLICY_LIMITS[key]
                    return (
                      <Fld key={key} label={limit.label} htmlFor={`policy-${key}`} hint={`${limit.unit} (${limit.min}–${limit.max})`}>
                        <input
                          id={`policy-${key}`}
                          inputMode="numeric"
                          value={rules[key]}
                          placeholder={`Default: ${platformPolicy[key]}`}
                          readOnly={!editable.slots}
                          onChange={(e) => setRules((current) => ({ ...current, [key]: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                          className={cn(IN, 'font-mono')}
                        />
                      </Fld>
                    )
                  })}
                </div>
                <p className="m-0 text-[12px] leading-snug text-muted">Leave a box empty for the plugpk default. Each booking keeps the rules it was made under.</p>
              </div>
            </details>
          </div>
        </Collapse>
      </div>

      {locked.length > 0 ? (
        <p className="m-0 flex items-start gap-2 text-[13px] leading-snug text-muted [&_svg]:mt-px [&_svg]:h-4 [&_svg]:w-4 [&_svg]:flex-none">
          <Ico name="shield" />
          <span>
            Only the owner can change {locked.join(' and ')} on this station. They can give you access under Team.
          </span>
        </p>
      ) : null}

      {message ? message.tone === 'error' ? <FormError>{message.text}</FormError> : <FormOk>{message.text}</FormOk> : null}
      <div>
        <button type="button" onClick={save} disabled={busy} className={btnClass('ink')}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          Save
        </button>
      </div>
    </div>
  )
}
