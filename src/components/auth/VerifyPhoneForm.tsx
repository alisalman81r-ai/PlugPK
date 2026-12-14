// src/components/auth/VerifyPhoneForm.tsx
'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { ALINK, ActionButton, ArrowEnd, LABEL, Notice } from './form-ui'
import { MessageCircle, RefreshCw } from '@/components/ui/icons'
import { sendMyPhoneCode, verifyMyPhoneCode } from '@/lib/db/phone-actions'
import { cn } from '@/lib/utils'

import { FIELD_CLASS, FIELD_ERROR, FIELD_OK } from './SignUpForm'

/**
 * Enter the six-digit code sent on WhatsApp to confirm a phone number. Shown
 * right after the email is confirmed at sign-up, and after a number is added
 * or changed in Settings. The first code is sent when the form opens.
 *
 * The account is already signed in and fully usable, so "Do this later"
 * simply moves on; the number stays pending (and is not a sign-in identifier)
 * until it is confirmed from Settings.
 */
export function VerifyPhoneForm({ phone, next }: { phone: string; next: string }) {
  const router = useRouter()
  const [code, setCode] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [sending, setSending] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [note, setNote] = React.useState<string | null>(null)
  const started = React.useRef(false)

  const send = React.useCallback(async (force: boolean) => {
    setSending(true)
    setError(null)
    setNote(null)
    try {
      const result = await sendMyPhoneCode({ force })
      if (result.ok) setNote(force ? result.message : null)
      else setError(result.message)
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
    }
    setSending(false)
  }, [])

  // The first code goes out when the form opens. A second open within a
  // minute (React's development double-run, a reload) reuses that code.
  React.useEffect(() => {
    if (started.current) return
    started.current = true
    void send(false)
  }, [send])

  const verify = async (event: React.FormEvent) => {
    event.preventDefault()
    const digits = code.replace(/\D/g, '')
    if (digits.length !== 6) {
      setError('Enter the 6-digit code from WhatsApp.')
      return
    }
    setBusy(true)
    setError(null)
    setNote(null)
    let result: Awaited<ReturnType<typeof verifyMyPhoneCode>>
    try {
      result = await verifyMyPhoneCode(digits)
    } catch {
      result = { ok: false, message: 'We could not reach the server. Check your connection and try again.' }
    }
    if (result.ok) {
      router.push(next)
      router.refresh()
      return
    }
    setBusy(false)
    setError(result.message)
    if (result.needsNewCode) setCode('')
  }

  return (
    <form onSubmit={verify} noValidate>
      <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-ink text-volt">
        <MessageCircle size={22} aria-hidden="true" />
      </span>
      <h2 className="m-0 font-display text-[30px] leading-[1.05] text-ink">Confirm your number.</h2>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">
        {sending ? 'Sending a 6-digit code on WhatsApp to ' : 'We sent a 6-digit code on WhatsApp to '}
        <span className="font-semibold text-ink">{phone}</span>. Once it is confirmed you can sign in with this number too.
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">It expires in 10 minutes and works once.</p>

      <label htmlFor="phone-code" className={`${LABEL} mt-6`}>
        WhatsApp code
      </label>
      <input
        id="phone-code"
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        placeholder="123456"
        aria-invalid={error ? true : undefined}
        className={cn(FIELD_CLASS, 'pl-4 pr-4 text-center font-mono text-2xl tracking-[0.5em]', error ? FIELD_ERROR : FIELD_OK)}
      />

      {error ? (
        <Notice tone="error" className="mt-4">
          {error}
        </Notice>
      ) : null}
      {note ? (
        <Notice tone="ok" className="mt-4">
          {note}
        </Notice>
      ) : null}

      <ActionButton type="submit" size="lg" fullWidth isLoading={busy} className="mt-6">
        Confirm number
        {busy ? null : <ArrowEnd />}
      </ActionButton>
      <ActionButton
        tone="line"
        size="lg"
        fullWidth
        isLoading={sending}
        onClick={() => {
          setCode('')
          void send(true)
        }}
        leftIcon={<RefreshCw size={18} aria-hidden="true" />}
        className="mt-3"
      >
        Send a new code
      </ActionButton>

      <p className="mt-6 text-center text-[15px] text-muted">
        <Link href={next} className={`${ALINK} inline-flex min-h-11 items-center`}>
          Do this later
        </Link>
        <span className="block text-[13px]">Until it is confirmed, sign in with your email.</span>
      </p>
    </form>
  )
}
