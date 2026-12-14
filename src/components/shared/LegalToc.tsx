// src/components/shared/LegalToc.tsx
'use client'

import * as React from 'react'

import { getLenis } from '@/components/motion/MotionProvider'
import { cn } from '@/lib/utils'

/**
 * The "On this page" card beside /terms and /privacy.
 *
 * ── Which row is marked ────────────────────────────────────────────────
 *
 * While reading, the current section is the last one whose top has passed a
 * line just under the sticky header (LegalPage gives the end of the sheet
 * enough room that every section, the last included, can reach that line).
 *
 * After a click, the clicked row is marked at once and stays marked: scroll
 * updates are ignored while the page glides there, so the mark does not run
 * through every section on the way, and it is released only when the reader
 * scrolls by themselves (wheel, touch or keys).
 *
 * ── Fitting the card ───────────────────────────────────────────────────
 *
 * Fifteen rows are taller than a laptop screen under the header, so the card
 * is capped at the viewport and its list scrolls on its own, keeping the
 * marked row in view. A progress line and "03 / 15" say where the reader is
 * in the whole page.
 */

interface TocSection {
  id: string
  title: string
}

/** Where a section's top should land: under the sticky header, as scroll-mt in LegalPage. */
function headerOffset(): number {
  const navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 72
  return navH + 24
}

export function LegalToc({ sections }: { sections: TocSection[] }) {
  const [active, setActive] = React.useState(sections[0]?.id ?? '')
  const [progress, setProgress] = React.useState(0)
  const locked = React.useRef<string | null>(null)
  const listRef = React.useRef<HTMLOListElement>(null)

  React.useEffect(() => {
    let frame = 0

    const update = () => {
      frame = 0
      const doc = document.documentElement
      const max = doc.scrollHeight - window.innerHeight
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
      if (locked.current) return

      const line = headerOffset() + 24
      let current = sections[0]?.id ?? ''
      for (const section of sections) {
        const el = document.getElementById(section.id)
        if (el && el.getBoundingClientRect().top - line <= 0) current = section.id
      }
      setActive((previous) => (previous === current ? previous : current))
    }

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    // The reader taking over ends a click's hold on the mark.
    const release = () => {
      if (!locked.current) return
      locked.current = null
      schedule()
    }

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    window.addEventListener('wheel', release, { passive: true })
    window.addEventListener('touchstart', release, { passive: true })
    window.addEventListener('keydown', release)
    return () => {
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('wheel', release)
      window.removeEventListener('touchstart', release)
      window.removeEventListener('keydown', release)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [sections])

  // Keep the marked row visible inside the card's own scroll, without moving the page.
  React.useEffect(() => {
    const list = listRef.current
    const row = list?.querySelector<HTMLElement>(`[data-toc="${active}"]`)
    if (!list || !row) return
    const top = row.offsetTop - list.offsetTop
    if (top < list.scrollTop + 8) list.scrollTo({ top: Math.max(0, top - 8), behavior: 'smooth' })
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight - 8) {
      list.scrollTo({
        top: top + row.offsetHeight - list.clientHeight + 8,
        behavior: 'smooth',
      })
    }
  }, [active])

  const go = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
    const target = document.getElementById(id)
    if (!target) return
    event.preventDefault()
    locked.current = id
    setActive(id)
    history.replaceState(null, '', `#${id}`)
    const offset = -headerOffset()
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(target, { offset, duration: 1 })
    else
      window.scrollTo({
        top: target.getBoundingClientRect().top + window.scrollY + offset,
        behavior: 'smooth',
      })
  }

  const index = Math.max(
    0,
    sections.findIndex((section) => section.id === active),
  )
  const pad = (n: number) => String(n).padStart(2, '0')

  return (
    <nav aria-label="On this page" className="hidden lg:block">
      <div className="sticky top-[calc(var(--nav-h)+20px)] flex max-h-[calc(100vh-var(--nav-h)-40px)] flex-col overflow-hidden rounded-3xl border border-ink/10 bg-white shadow-e1">
        <div className="shrink-0 px-5 pb-3 pt-5">
          <div className="flex items-center justify-between gap-3 px-2">
            <p className="m-0 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
              On this page
            </p>
            <p className="m-0 font-mono text-[11px] font-semibold tabular-nums text-muted" aria-live="polite">
              <span className="text-ink">{pad(index + 1)}</span> / {pad(sections.length)}
            </p>
          </div>
          <div aria-hidden="true" className="mx-2 mt-3 h-1 overflow-hidden rounded-full bg-ink/[.07]">
            <div
              className="h-full origin-left rounded-full bg-volt transition-transform duration-150"
              style={{ transform: `scaleX(${progress})` }}
            />
          </div>
        </div>

        <ol
          ref={listRef}
          data-lenis-prevent
          className="m-0 grid min-h-0 list-none gap-1 overflow-y-auto overscroll-contain px-3 pb-4 pt-1"
        >
          {sections.map((section, i) => {
            const isActive = section.id === active
            return (
              <li key={section.id} data-toc={section.id}>
                <a
                  href={`#${section.id}`}
                  aria-current={isActive ? 'location' : undefined}
                  onClick={(event) => go(event, section.id)}
                  className={cn(
                    'group flex items-start gap-3 rounded-xl border-[1.5px] px-3 py-2.5 text-[14px] leading-snug no-underline outline-none',
                    'transition-[background-color,border-color,color,box-shadow] duration-200 focus-visible:shadow-[0_0_0_3px_rgba(212,255,58,.55)]',
                    isActive
                      ? 'border-volt bg-volt/20 font-semibold text-ink shadow-[0_0_0_3px_rgba(212,255,58,.22)]'
                      : 'border-transparent text-[#33363b] hover:bg-ink/[.04] hover:text-ink',
                  )}
                >
                  <span
                    className={cn(
                      'mt-px grid h-[22px] min-w-[28px] place-items-center rounded-md font-mono text-[11px] font-semibold tabular-nums transition-colors duration-200',
                      isActive ? 'bg-ink text-volt' : 'bg-ink/[.05] text-muted group-hover:text-ink',
                    )}
                  >
                    {pad(i + 1)}
                  </span>
                  <span className="min-w-0 flex-1">{section.title}</span>
                </a>
              </li>
            )
          })}
        </ol>
      </div>
    </nav>
  )
}
