// src/components/business/team/AcceptInvite.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { FormError } from '@/components/admin/network-kit'
import { BtnArrow, btnClass } from '@/components/v2/ui'
import { acceptInvite } from '@/lib/db/team-actions'

/** Accepts the invite as the signed-in account, then opens the portal. */
export function AcceptInvite({ token }: { token: string }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const accept = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await acceptInvite(token)
      if (!result.ok) {
        setError(result.message ?? 'Could not accept the invite.')
        return
      }
      router.push('/business/dashboard')
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid justify-items-center gap-4">
      {error ? (
        <div className="w-full">
          <FormError>{error}</FormError>
        </div>
      ) : null}
      <button type="button" onClick={accept} disabled={busy} className={btnClass('ink', 'lg')}>
        {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : null}
        Accept and open the portal
        {busy ? null : <BtnArrow />}
      </button>
    </div>
  )
}
