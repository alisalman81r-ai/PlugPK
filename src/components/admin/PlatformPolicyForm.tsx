// src/components/admin/PlatformPolicyForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { btnClass, Fld, FormError, Ico, IN } from '@/components/admin/network-kit'
import { FormOk } from '@/components/business/host/biz-kit'
import { checkPolicy, describePolicy, POLICY_KEYS, POLICY_LIMITS, type BookingPolicyValues, type PolicyKey } from '@/lib/booking-policy'
import { savePlatformPolicy } from '@/lib/db/policy-actions'
import { cn } from '@/lib/utils'

/**
 * The platform's default booking rules. Every listing uses them unless its
 * host has changed a value; the preview is what drivers read before booking.
 */
export function PlatformPolicyForm({ initial }: { initial: BookingPolicyValues }) {
  const router = useRouter()
  const [values, setValues] = React.useState<Record<PolicyKey, string>>(
    () => Object.fromEntries(POLICY_KEYS.map((key) => [key, String(initial[key])])) as Record<PolicyKey, string>,
  )
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const checked = checkPolicy(values)

  const save = async () => {
    setBusy(true)
    setMessage(null)
    const result = await savePlatformPolicy(
      Object.fromEntries(POLICY_KEYS.map((key) => [key, Number(values[key])])) as unknown as BookingPolicyValues,
    ).catch(() => ({ ok: false, message: 'Could not reach plugpk.' }))
    setBusy(false)
    if (!result.ok) setMessage({ tone: 'error', text: result.message ?? 'Could not save.' })
    else {
      setMessage({ tone: 'ok', text: 'Saved. New bookings everywhere use these rules, unless a host has changed a value for their listing.' })
      router.refresh()
    }
  }

  return (
    <div className="grid gap-[18px]">
      <div className="grid grid-cols-2 gap-3.5 max-[640px]:grid-cols-1">
        {POLICY_KEYS.map((key) => {
          const limit = POLICY_LIMITS[key]
          return (
            <Fld key={key} label={limit.label} htmlFor={`platform-${key}`} hint={`${limit.unit} · ${limit.min}–${limit.max}`}>
              <input
                id={`platform-${key}`}
                inputMode="numeric"
                value={values[key]}
                onChange={(e) => setValues((current) => ({ ...current, [key]: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                className={cn(IN, 'font-mono')}
              />
            </Fld>
          )
        })}
      </div>
      {checked.ok ? (
        <ul className="m-0 grid gap-1.5 rounded-[14px] bg-ink p-4 pl-8 text-[13px] leading-relaxed text-white/80">
          {describePolicy(checked.value).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : (
        <FormError>{checked.message}</FormError>
      )}
      {message ? message.tone === 'error' ? <FormError>{message.text}</FormError> : <FormOk>{message.text}</FormOk> : null}
      <div>
        <button type="button" onClick={save} disabled={busy || !checked.ok} className={btnClass('ink')}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          Save platform policy
        </button>
      </div>
    </div>
  )
}
