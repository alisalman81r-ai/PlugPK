// src/components/dashboard/CheckInQr.tsx
'use client'

import * as React from 'react'

import { Dialog } from '@/components/ui/Dialog'

/**
 * The driver's check-in code: shown on arrival for the host to scan with
 * their phone camera. The image comes from /api/check-in-qr/<id>, which only
 * serves it to this driver.
 */
export function CheckInQr({ bookingId, listingName, when }: { bookingId: string; listingName: string; when: string }) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white transition-opacity hover:opacity-90"
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <path d="M14 14h3v3M21 14v.01M14 21h7v-4" />
        </svg>
        Check-in QR
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Check-in code" description={`${listingName} · ${when}`}>
        <div className="grid justify-items-center gap-4 text-center">
          {open ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`/api/check-in-qr/${bookingId}`}
              alt="Check-in QR code"
              width={260}
              height={260}
              className="h-[260px] w-[260px] rounded-2xl border border-ink/10 bg-white p-3"
            />
          ) : null}
          <p className="m-0 max-w-sm text-sm text-muted">
            When you arrive, show this to the host. They scan it with their phone camera to check you in. Turn your screen brightness up if it
            does not scan.
          </p>
        </div>
      </Dialog>
    </>
  )
}
