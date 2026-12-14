// src/components/ui/Dialog.tsx
'use client'

import { X } from '@/components/ui/icons'
import * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * A modal built on the native <dialog> element: the browser traps focus,
 * closes on Escape, returns focus to the opener and makes the page behind it
 * inert, so none of that is reimplemented here. Clicking the backdrop closes
 * it too. On phones it rises from the bottom as a sheet.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: {
  open: boolean
  onClose: () => void
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  const ref = React.useRef<HTMLDialogElement>(null)
  const titleId = React.useId()

  React.useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        // A click on the <dialog> itself (not its content) is the backdrop.
        if (event.target === ref.current) onClose()
      }}
      className={cn(
        'm-0 mt-auto w-full max-w-none rounded-t-[24px] border-0 bg-white p-0 text-ink shadow-[0_-20px_60px_-20px_rgba(11,12,14,.35)] backdrop:bg-ink/45 backdrop:backdrop-blur-[2px]',
        'sm:m-auto sm:w-[min(560px,calc(100vw-32px))] sm:rounded-[24px] sm:shadow-[0_40px_90px_-30px_rgba(11,12,14,.45)]',
        'max-h-[92dvh] overflow-y-auto overscroll-contain',
        className,
      )}
    >
      {open ? (
        <div className="p-5 sm:p-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h2 id={titleId} className="m-0 font-display text-[24px] font-normal leading-[1.15] text-ink">
                {title}
              </h2>
              {description ? <p className="mb-0 mt-1.5 text-sm text-muted">{description}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-1.5 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}
