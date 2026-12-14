// src/components/dashboard/DeleteAccountPanel.tsx
'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { deleteMyAccount } from '@/lib/db/account-deletion-actions'
import { cn } from '@/lib/utils'

import { ISpin, ITrash } from './acct-icons'
import { abtn, ADLG, ADLG_BTNS, ADLG_H2, ADLG_P, AIN, ALABEL, ErrorNote, PANEL, PANEL_H2, PANEL_SUB } from './dash-ui'

/**
 * The last panel on Account settings: delete this account.
 *
 * The server (account-deletion-actions.ts) does the deciding and removes
 * everything the account added; this only asks for the confirmation and
 * says what happens. The confirmation is the password, or
 * typing DELETE for an account made with Google or Apple that has none.
 */
export function DeleteAccountPanel({ hasPassword }: { hasPassword: boolean }) {
  const router = useRouter()
  const dialog = React.useRef<HTMLDialogElement>(null)
  const [value, setValue] = React.useState('')
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const open = () => {
    setValue('')
    setError(null)
    dialog.current?.showModal()
  }

  const confirm = async () => {
    setPending(true)
    setError(null)
    try {
      const result = await deleteMyAccount(hasPassword ? { password: value } : { confirmText: value })
      if (!result.ok) {
        setError(result.message ?? 'Could not delete your account.')
        setPending(false)
        return
      }
    } catch {
      setError('We could not reach the server. Check your connection and try again.')
      setPending(false)
      return
    }
    // Signed out by the server; the account pages are no longer reachable.
    router.push('/?account=deleted')
    router.refresh()
  }

  const ready = hasPassword ? value.length > 0 : value.trim().toUpperCase() === 'DELETE'

  return (
    <>
      <section id="delete-account" className={cn(PANEL, 'border-[#FF5A1F]/25')}>
        <h2 className={PANEL_H2}>Delete account</h2>
        <p className={PANEL_SUB}>
          Permanently removes your account and everything you added to plugpk: your profile, reviews, community posts and comments, saved stations,
          cars, routes and bookings, and any charger or service listing you own, with its photos and bookings. You are signed out everywhere. This
          cannot be undone.
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button type="button" onClick={open} className={abtn('danger', 'md', 'max-[640px]:w-full')}>
            <ITrash />
            <span>Delete my account</span>
          </button>
        </div>
      </section>

      <dialog
        ref={dialog}
        aria-labelledby="delAcctT"
        data-lenis-prevent
        className={ADLG}
        onClick={(event) => {
          if (event.target === event.currentTarget && !pending) dialog.current?.close()
        }}
      >
        <h2 id="delAcctT" className={ADLG_H2}>
          Delete your account?
        </h2>
        <p className={ADLG_P}>

          Your account, reviews, posts, bookings and any listings you own are removed from plugpk for good. This cannot be undone.
        </p>

        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (ready && !pending) void confirm()
          }}
          className="mt-4 grid gap-2"
        >
          <label htmlFor="del-acct-confirm" className={ALABEL}>
            {hasPassword ? 'Enter your password to confirm' : 'Type DELETE to confirm'}
          </label>
          <input
            id="del-acct-confirm"
            type={hasPassword ? 'password' : 'text'}
            autoComplete={hasPassword ? 'current-password' : 'off'}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={hasPassword ? '' : 'DELETE'}
            className={AIN}
          />

          {error ? <ErrorNote className="mt-2">{error}</ErrorNote> : null}

          <div className={ADLG_BTNS}>
            <button type="button" disabled={pending} onClick={() => dialog.current?.close()} className={abtn('line', 'md', 'max-[640px]:w-full')}>
              Cancel
            </button>
            <button type="submit" disabled={!ready || pending} className={abtn('danger', 'md', 'max-[640px]:w-full')}>
              {pending ? <ISpin /> : null}
              <span>Delete account</span>
            </button>
          </div>
        </form>
      </dialog>
    </>
  )
}
