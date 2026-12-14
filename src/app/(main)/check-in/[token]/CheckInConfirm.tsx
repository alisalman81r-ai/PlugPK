// src/app/(main)/check-in/[token]/CheckInConfirm.tsx
'use client'

import { CheckCircle2, Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { checkInByToken } from '@/lib/db/host-actions'

/**
 * The host confirms the arrival they just scanned. A button, not an automatic
 * check-in on page load: opening a link (a preview, a mis-scan) never changes
 * a booking by itself.
 */
export function CheckInConfirm({ token, label }: { token: string; label: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const confirm = async () => {
    setBusy(true)
    setError(null)
    const result = await checkInByToken(token).catch(() => ({ ok: false, message: 'Could not reach plugpk. Check your connection.' }))
    setBusy(false)
    if (!result.ok) setError(result.message ?? 'Could not check this booking in.')
    else router.refresh()
  }

  return (
    <div>
      <button
        type="button"
        onClick={confirm}
        disabled={busy}
        className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-6 text-base font-semibold text-white transition-opacity disabled:opacity-60 sm:w-auto"
      >
        {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
        {label}
      </button>
      {error ? (
        <p role="alert" className="mb-0 mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  )
}
