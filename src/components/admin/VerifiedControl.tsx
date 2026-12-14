// src/components/admin/VerifiedControl.tsx
'use client'

import * as React from 'react'

import { VERIFIED_FULL_SMALL, type VerifiedKind } from '@/components/station/VerifiedBadge'
import {
  VERIFICATION_VALID_MONTHS,
  formatVerifiedDate,
  isVerificationCurrent,
  verificationExpiresAt,
} from '@/lib/station-verification'
import { cn } from '@/lib/utils'

/*
  The admin's Verified switch, shared by the station and partner-listing forms.
  It sits at the top of the form, as its own card, because it is the one
  setting on the page that puts a public claim next to the station.

  Posts `isVerified` (the switch) and `verifyRenew` ("Checked again today").
  The server works out the date (nextVerification), so a phone-number fix
  saved on an already-verified station never quietly restarts its six months.
*/

export interface VerifiedControlProps {
  isVerified: boolean
  /** ISO date of the last check, if any. */
  verifiedAt?: string | null
  /** Who checked it, if recorded. */
  verifiedBy?: string | null
  /** "station" or "listing", for the wording. */
  noun?: string
  /** What the form's save button says, for the "not saved yet" hint. */
  saveLabel?: string
  /** Which character to show: the charger (stations) or the mechanic (services). */
  kind?: VerifiedKind
}

type Tone = 'on' | 'due' | 'off'

const TONE: Record<Tone, { card: string; pill: string }> = {
  on: { card: 'border-[#12a150]/45 bg-[#12a150]/[0.06]', pill: 'bg-[#12a150] text-white' },
  due: { card: 'border-[rgba(255,176,32,.7)] bg-[rgba(255,176,32,.08)]', pill: 'bg-[#FFB020] text-ink' },
  off: { card: 'border-ink/15 bg-white', pill: 'bg-ink/[.07] text-muted' },
}

export function VerifiedControl({
  isVerified,
  verifiedAt,
  verifiedBy,
  noun = 'station',
  saveLabel = 'Save',
  kind = 'station',
}: VerifiedControlProps) {
  const [on, setOn] = React.useState(isVerified)
  const [renew, setRenew] = React.useState(false)
  const id = React.useId()

  const current = isVerificationCurrent({ isVerified, verifiedAt })
  const savedTone: Tone = !isVerified ? 'off' : current ? 'on' : 'due'
  // What the card shows follows the switch, so turning it on looks like "on" at once.
  const tone: Tone = !on ? 'off' : isVerified ? (renew ? 'on' : savedTone) : 'on'
  const pending = on !== isVerified || renew

  let pill: string
  let status: React.ReactNode
  if (!on) {
    pill = 'Not verified'
    status = isVerified
      ? 'Saving will remove the badge and its check date.'
      : `Switch on once you have checked this ${noun}. The badge then shows ${
          kind === 'service' ? `in the services directory and on the ${noun}'s page` : `on the map, the ${noun} page and route stops`
        } for ${VERIFICATION_VALID_MONTHS} months.`
  } else if (!isVerified || renew) {
    pill = 'Verified'
    status = `Checked today. The badge will show until ${formatVerifiedDate(verificationExpiresAt(new Date()))}.`
  } else if (current && verifiedAt) {
    pill = `Verified until ${formatVerifiedDate(verificationExpiresAt(verifiedAt))}`
    status = (
      <>
        Checked {formatVerifiedDate(verifiedAt)}
        {verifiedBy ? ` by ${verifiedBy}` : ''}. The badge is showing on the public site.
      </>
    )
  } else {
    pill = 'Re-check due'
    status = verifiedAt ? (
      <>
        Last checked {formatVerifiedDate(verifiedAt)}
        {verifiedBy ? ` by ${verifiedBy}` : ''}; the {VERIFICATION_VALID_MONTHS} months ran out on {formatVerifiedDate(verificationExpiresAt(verifiedAt))}. The badge is hidden until somebody checks it again.
      </>
    ) : (
      'Ticked before check dates were recorded. The badge is hidden until somebody checks it.'
    )
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn('rounded-[24px] border-2 p-[clamp(18px,2.6vw,26px)] transition-colors duration-200', TONE[tone].card)}
    >
      <div className="flex items-center gap-4 max-[560px]:flex-wrap">
        {/* The character itself, large: the same face the public badge uses. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={VERIFIED_FULL_SMALL[kind]}
          width={72}
          height={92}
          alt=""
          aria-hidden="true"
          className={cn(
            'h-[92px] w-[72px] shrink-0 object-contain transition-[filter,opacity] duration-200',
            on ? 'drop-shadow-[0_6px_10px_rgba(11,12,14,.25)]' : 'opacity-50 grayscale',
          )}
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id={`${id}-title`} className="m-0 font-display text-[24px] font-normal leading-[1.1] text-ink">
              {kind === 'service' ? 'Verified service' : 'Verified by plugpk'}
            </h2>
            <span className={cn('inline-flex h-[26px] items-center rounded-full px-3 text-[12.5px] font-semibold', TONE[tone].pill)}>{pill}</span>
          </div>
          <p className="mb-0 mt-1.5 text-[14.5px] text-muted">{status}</p>
        </div>

        {/* A real checkbox, drawn as a switch: it posts with the form like
            any other field, and the keyboard and screen readers treat it as one. */}
        <label htmlFor={`${id}-switch`} className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 max-[560px]:ml-auto">
          <span className="text-sm font-semibold text-ink">{on ? 'On' : 'Off'}</span>
          <input
            id={`${id}-switch`}
            type="checkbox"
            role="switch"
            name="isVerified"
            checked={on}
            onChange={(event) => {
              setOn(event.target.checked)
              if (!event.target.checked) setRenew(false)
            }}
            aria-describedby={`${id}-title`}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={cn(
              'relative h-[34px] w-[62px] rounded-full transition-colors duration-200',
              'peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2',
              on ? 'bg-[#12a150]' : 'bg-ink/20',
            )}
          >
            <span
              className={cn(
                'absolute left-[3px] top-[3px] h-7 w-7 rounded-full bg-white shadow-[0_2px_6px_rgba(11,12,14,.3)] transition-transform duration-200',
                on ? 'translate-x-7' : 'translate-x-0',
              )}
            />
          </span>
        </label>
      </div>

      {/* Only for one that is already on: restarting the six months is a claim
          that somebody looked again today, so it is its own deliberate tick. */}
      {on && isVerified ? (
        <label
          className={cn(
            'mt-4 flex cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] px-4 py-3 text-[14.5px] font-medium text-ink transition-colors',
            renew ? 'border-[#12a150] bg-white' : savedTone === 'due' ? 'border-[rgba(255,176,32,.8)] bg-white' : 'border-ink/[.12] bg-white/70 hover:border-ink/30',
          )}
        >
          <input
            type="checkbox"
            name="verifyRenew"
            checked={renew}
            onChange={(event) => setRenew(event.target.checked)}
            className="h-5 w-5 cursor-pointer rounded accent-[#12a150]"
          />
          Checked again today — restart the {VERIFICATION_VALID_MONTHS} months
        </label>
      ) : null}

      {pending ? (
        <p role="status" className="mb-0 mt-3 text-sm font-semibold text-ink">
          Not saved yet — press “{saveLabel}” at the bottom of the page.
        </p>
      ) : null}
    </section>
  )
}
