// src/components/admin/MemberCreateForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { createMember } from '@/lib/db/member-actions'
import { cn } from '@/lib/utils'

import { FGRID, Fld, FORM_ACTS, FORM_COL, FormCard, FormError, IN, Ico, btnClass } from './network-kit'
import { Ico as PeopleIco } from './people/kit'
import { runAction } from './run-action'

type Kind = 'driver' | 'partner'

/**
 * Members → Add account.
 *
 * A driver account, or a partner: the same account, then its charger listing
 * in the business form with this account as the owner. The password is made
 * by the server and shown here once (createMember).
 */
export function MemberCreateForm() {
  const router = useRouter()
  const [isPending, startTransition] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [existingId, setExistingId] = React.useState<string | null>(null)
  const [kind, setKind] = React.useState<Kind>('driver')
  const [mustChange, setMustChange] = React.useState(true)
  const [created, setCreated] = React.useState<{ id: string; name: string; email: string; password: string; kind: Kind; mustChange: boolean } | null>(null)
  const [copied, setCopied] = React.useState(false)

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setError(null)
    setExistingId(null)
    startTransition(true)
    const result = await runAction(() => createMember(form))
    startTransition(false)
    if (!result.ok || !('id' in result) || !result.id || !result.password) {
      setError(result.message ?? 'Could not create the account.')
      if ('existingId' in result && result.existingId) setExistingId(result.existingId)
      return
    }
    setCreated({
      id: result.id,
      name: String(form.get('name') ?? '').trim(),
      email: String(form.get('email') ?? '').trim().toLowerCase(),
      password: result.password,
      kind,
      mustChange,
    })
    router.refresh()
  }

  const copy = async () => {
    if (!created) return
    try {
      await navigator.clipboard.writeText(created.password)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard blocked: the password is on screen to copy by hand.
    }
  }

  if (created) {
    return (
      <div className={FORM_COL}>
        <FormCard title={`Account created for ${created.name}`} sub={created.email}>
          <div className="mt-[22px] grid gap-3 rounded-[18px] border border-[#12a150]/30 bg-[rgba(18,161,80,.06)] p-[18px]">
            <span className="text-sm font-semibold text-ink">Password</span>
            <div className="flex flex-wrap items-center gap-2.5">
              <code className="rounded-xl bg-white px-3.5 py-2.5 font-mono text-[17px] tracking-wide text-ink">{created.password}</code>
              <button type="button" onClick={() => void copy()} className={btnClass('line', 'sm')}>
                <PeopleIco n={copied ? 'check' : 'copy'} />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="m-0 text-[13.5px] text-muted">
              Shown only now; it is not stored anywhere readable. Pass it on to the person who will use the account. The
              email is already confirmed, so they can sign in straight away
              {created.mustChange
                ? ', and they will be asked to choose a new password the first time they sign in on the website.'
                : '. They keep this password until they change it.'}
            </p>
          </div>
        </FormCard>

        <div className={FORM_ACTS}>
          {created.kind === 'partner' ? (
            <>
              <Link href={`/admin/businesses/new?owner=${created.id}`} className={btnClass('ink')}>
                <Ico name="plus" />
                Next: add their charger listing
              </Link>
              <Link href={`/admin/services/new?owner=${created.id}`} className={btnClass('ink')}>
                <Ico name="plus" />
                Next: add their service listing
              </Link>
            </>
          ) : null}
          <Link href={`/admin/members/${created.id}`} className={btnClass(created.kind === 'partner' ? 'line' : 'ink')}>
            Open the account
          </Link>
          <Link href="/admin/members" className={btnClass('line')}>
            All members
          </Link>
        </div>
        {created.kind === 'partner' ? (
          <p className="m-0 text-[13.5px] text-muted">
            The partner portal opens for this account once it owns a charger or service listing — or both, with a switch
            between the two. A pending listing is enough, and stays off the map and out of the directory.
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className={FORM_COL}>
      <FormCard title="Account" sub="The same details sign-up asks for. The password is made for you and shown once.">
        <div className={FGRID}>
          <Fld label="Full name" htmlFor="name" required>
            <input id="name" name="name" required maxLength={80} placeholder="Ahmed Khan" className={IN} />
          </Fld>
          <Fld label="Email" htmlFor="email" required hint="Counted as confirmed: no code is emailed.">
            <input id="email" name="email" type="email" required maxLength={254} placeholder="name@example.com" className={IN} />
          </Fld>
          <Fld label="City" htmlFor="city" optional>
            <input id="city" name="city" maxLength={80} placeholder="Lahore" className={IN} />
          </Fld>
        </div>
      </FormCard>

      <FormCard title="Type" sub="A partner gets a charger or service listing next, which opens the partner portal for this account." i={1}>
        <div className="mt-[22px] grid grid-cols-2 gap-3 max-[760px]:grid-cols-1" role="radiogroup" aria-label="Account type">
          {(
            [
              { value: 'driver', title: 'Driver', text: 'Map, saved stations, garage, community.' },
              { value: 'partner', title: 'Partner', text: 'Everything a driver has, plus the partner portal for their charger or service listings.' },
            ] as const
          ).map((option) => (
            <label
              key={option.value}
              className={cn(
                'flex cursor-pointer items-start gap-3 rounded-[14px] border-[1.5px] bg-white px-4 py-3.5 transition-colors',
                kind === option.value ? 'border-ink' : 'border-ink/[.12] hover:border-ink/30',
              )}
            >
              <input
                type="radio"
                name="kind"
                value={option.value}
                checked={kind === option.value}
                onChange={() => setKind(option.value)}
                className="mt-1 h-4 w-4 cursor-pointer accent-ink"
              />
              <span className="grid gap-1">
                <span className="text-[15px] font-semibold text-ink">{option.title}</span>
                <span className="text-[13.5px] text-muted">{option.text}</span>
              </span>
            </label>
          ))}
        </div>
      </FormCard>

      <FormCard title="Password" sub="Generated when the account is created, and shown once." i={2}>
        <label
          className={cn(
            'mt-[22px] flex cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] bg-white px-4 py-3 text-[14.5px] font-medium text-ink transition-colors',
            mustChange ? 'border-ink' : 'border-ink/[.12] hover:border-ink/30',
          )}
        >
          <input
            type="checkbox"
            name="mustChangePassword"
            checked={mustChange}
            onChange={(event) => setMustChange(event.target.checked)}
            className="h-5 w-5 cursor-pointer rounded accent-ink"
          />
          Must choose a new password at the first sign-in
        </label>
        <p className="mb-0 mt-3 text-[13.5px] text-muted">
          Leave this off for an account whose password must keep working as given, such as the sign-in for an app
          store&rsquo;s reviewers.
        </p>
      </FormCard>

      {error ? (
        <FormError>
          {error}
          {existingId ? (
            <>
              {' '}
              <Link href={`/admin/members/${existingId}`} className="font-semibold underline">
                Open that account
              </Link>
            </>
          ) : null}
        </FormError>
      ) : null}

      <div className={FORM_ACTS}>
        <button type="submit" disabled={isPending} className={btnClass('ink')}>
          {isPending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="plus" />}
          Create account
        </button>
        <Link href="/admin/members" className={btnClass('line')}>
          Cancel
        </Link>
      </div>
    </form>
  )
}
