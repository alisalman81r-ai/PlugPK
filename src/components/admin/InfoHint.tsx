// src/components/admin/InfoHint.tsx
'use client'

import * as React from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/lib/utils'

import { AdmIcon } from './admin-icons'

/**
 * "What is this box for?", answered in place — the design's `.help` (a small
 * `?` in a ring beside a title), opening a note card.
 *
 * Panels show exactly what the database can answer; the explanation of what
 * they mean sits beside them rather than inside them, instead of sample
 * numbers. A hint should say what it counts, where it comes from, and what to
 * do about it — in that order.
 *
 * A button, not a title attribute: `title` needs a still mouse, never appears
 * on touch and is invisible to a keyboard. This opens on click or Enter and
 * closes on Escape or an outside click.
 */

export interface InfoHintProps {
  /** What this box is for. Two or three sentences at most. */
  children: React.ReactNode
  /** Named in the accessible label, so the button is not one of forty "more info"s. */
  label: string
  className?: string
  /** Which side to open towards, where the default would leave the card. */
  align?: 'left' | 'right'
}

export function InfoHint({ children, label, className, align = 'right' }: InfoHintProps) {
  const [isOpen, setIsOpen] = React.useState(false)
  const containerRef = React.useRef<HTMLSpanElement>(null)
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const popRef = React.useRef<HTMLSpanElement>(null)

  /*
    The note is drawn in a portal on the admin root (.adm, where its styles
    apply) with fixed coordinates from the button. Inside a KPI card it was cut
    off by the card's overflow and covered by the card's link, so a click on
    "?" showed nothing. It opens upward when there is no room below, and stays
    inside the window.
  */
  const [pos, setPos] = React.useState<React.CSSProperties | null>(null)
  const [host, setHost] = React.useState<Element | null>(null)
  const place = React.useCallback(() => {
    const r = buttonRef.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.min(300, window.innerWidth - 48)
    const height = popRef.current?.offsetHeight ?? 160
    const margin = 12
    let left = align === 'right' ? r.left - 8 : r.right + 8 - width
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin))
    const below = r.bottom + 8
    const top = below + height > window.innerHeight - margin && r.top - 8 - height > margin ? r.top - 8 - height : below
    setPos({ position: 'fixed', top, left, right: 'auto', width, zIndex: 1000 })
  }, [align])
  React.useLayoutEffect(() => {
    if (!isOpen) {
      setPos(null)
      return
    }
    setHost(containerRef.current?.closest('.adm') ?? document.body)
    place()
    // Measure again once the note has rendered at its real height.
    const frame = requestAnimationFrame(place)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [isOpen, place])

  React.useEffect(() => {
    if (!isOpen) return

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node
      if (!containerRef.current?.contains(target) && !popRef.current?.contains(target)) setIsOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen])

  return (
    <span ref={containerRef} className={cn('hint', className)}>
      <button
        ref={buttonRef}
        type="button"
        className="help"
        onClick={() => setIsOpen((open) => !open)}
        aria-expanded={isOpen}
        aria-label={`What is “${label}”?`}
      >
        ?
      </button>

      {isOpen && host
        ? createPortal(
            <span
              ref={popRef}
              role="note"
              className={cn('hint__pop', align === 'right' ? 'hint__pop--r' : 'hint__pop--l')}
              style={pos ?? { position: 'fixed', visibility: 'hidden' }}
            >
              <span className="hint__head">
                <span className="hint__lab">{label}</span>
                <button type="button" className="hint__x" onClick={() => setIsOpen(false)} aria-label="Close">
                  <AdmIcon name="x" />
                </button>
              </span>
              <span className="hint__body">{children}</span>
            </span>,
            host,
          )
        : null}
    </span>
  )
}
