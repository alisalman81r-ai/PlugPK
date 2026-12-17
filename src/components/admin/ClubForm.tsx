// src/components/admin/ClubForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { cityOptions } from '@/lib/constants'

import { useAdminToast } from './AdminToast'
import { FGRID, FieldSelect, Fld, FORM_ACTS, FORM_COL, FormCard, FormError, IN, Ico, TEXTAREA, btnClass } from './network-kit'
import { runAction } from './run-action'
import { useUnsavedChanges } from './useUnsavedChanges'

export interface ClubFormProps {
  /** Undefined means create. */
  club?: { id: string; name: string; city: string; description: string }
  action: (form: FormData) => Promise<{ ok: boolean; message?: string; id?: string }>
}

/** A club's name, city and description: what Community → Clubs shows. */
export function ClubForm({ club, action }: ClubFormProps) {
  const router = useRouter()
  const toast = useAdminToast()
  const [isPending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const formRef = React.useRef<HTMLFormElement>(null)
  const { markClean, confirmLeave } = useUnsavedChanges(formRef)

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setError(null)

    startTransition(async () => {
      const result = await runAction(() => action(form))
      if (result.ok) {
        markClean()
        toast.success(result.message ?? 'Saved.')
        router.push('/admin/clubs')
        router.refresh()
      } else {
        setError(result.message ?? 'Could not save.')
      }
    })
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={FORM_COL}>
      <FormCard title="Club" sub="Shown on the Clubs page of the community and on the club's own page.">
        <div className={FGRID}>
          <Fld label="Name" htmlFor="name" required full>
            <input id="name" name="name" required maxLength={120} defaultValue={club?.name} className={IN} />
          </Fld>

          <Fld label="City" htmlFor="city" required>
            <FieldSelect id="city" name="city" required defaultValue={club?.city ?? ''}>
              <option value="" disabled>
                Select a city
              </option>
              {cityOptions(club?.city).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </FieldSelect>
          </Fld>

          <Fld label="Description" htmlFor="description" required full hint="One or two sentences: who the club is for and what it does.">
            <textarea id="description" name="description" required rows={4} maxLength={1000} defaultValue={club?.description} className={TEXTAREA} />
          </Fld>
        </div>
      </FormCard>

      {error ? <FormError>{error}</FormError> : null}

      <div className={FORM_ACTS}>
        <button type="submit" disabled={isPending} className={btnClass('ink')}>
          {isPending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          {club ? 'Save changes' : 'Create club'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirmLeave()) router.push('/admin/clubs')
          }}
          className={btnClass('line')}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
