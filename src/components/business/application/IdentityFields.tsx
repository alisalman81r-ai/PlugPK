// src/components/business/application/IdentityFields.tsx
'use client'

import { Lock } from '@/components/ui/icons'

import { normalizeCnic, type DocumentKind, type IdType } from '@/lib/listing-application'
import { cn } from '@/lib/utils'

export interface IdentityDraft {
  idNumber: string
  idDetail: string
  /** The address printed on the CNIC, or the registered address on the licence. */
  address: string
  files: Partial<Record<DocumentKind, File>>
}

export const EMPTY_IDENTITY: IdentityDraft = { idNumber: '', idDetail: '', address: '', files: {} }

const FIELD =
  'h-12 w-full rounded-xl border-[1.5px] border-slate-200 bg-white px-4 text-ui text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-plug-blue-500 focus:shadow-focus'

/** Groups digits as they are typed: 35202-1234567-1. */
function formatCnicInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 13)
  if (digits.length <= 5) return digits
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`
}

export interface IdentityFieldsProps {
  idType: IdType
  value: IdentityDraft
  onChange: (next: IdentityDraft) => void
  /** Document kinds already on record, when finishing an application. */
  onFile?: string[]
  idPrefix: string
}

/**
 * Proof of who is listing: the owner's CNIC number, for every kind of
 * listing. Said up front that it is never published — a CNIC is not something
 * people hand over without knowing where it goes. (`idType`, `onFile` and the
 * draft's other fields are kept so existing callers need no change.)
 */
export function IdentityFields({ idType: _idType, value, onChange, onFile: _onFile, idPrefix }: IdentityFieldsProps) {
  return (
    <section aria-labelledby={`${idPrefix}-identity`} className="rounded-2xl border-[1.5px] border-slate-200 bg-slate-50/60 p-5">
      <h3 id={`${idPrefix}-identity`} className="text-base font-bold text-slate-900">
        Verify your identity
      </h3>
      <p className="mt-1 flex items-start gap-1.5 text-ui-sm text-slate-500">
        <Lock size={14} className="mt-0.5 shrink-0 text-slate-400" aria-hidden="true" />
        Your CNIC is used only to confirm who owns this listing. It is never shown on your listing and only the plugpk review team can see it.
      </p>

      <div className="mt-5">
        <label htmlFor={`${idPrefix}-cnic`} className="mb-2 block text-sm font-semibold text-slate-700">
          CNIC number *
        </label>
        <input
          id={`${idPrefix}-cnic`}
          inputMode="numeric"
          autoComplete="off"
          required
          value={value.idNumber}
          onChange={(e) => onChange({ ...value, idNumber: formatCnicInput(e.target.value) })}
          placeholder="35202-1234567-1"
          className={cn(FIELD, 'font-mono tracking-wide sm:max-w-sm')}
        />
        <p className="mt-1.5 text-ui-sm text-slate-500">The owner&rsquo;s 13-digit CNIC, as printed on the card.</p>
      </div>
    </section>
  )
}

/** The form's own check, matching the server's, so mistakes show before sending. */
export function identityProblem(_idType: IdType, value: IdentityDraft, _onFile: string[] = []): string | null {
  if (!normalizeCnic(value.idNumber)) return 'Enter your 13-digit CNIC number, like 35202-1234567-1.'
  return null
}
