// src/components/cars/CarStickyBar.tsx
'use client'

import Image from 'next/image'
import * as React from 'react'

import { GLASS_EDGE, GLASS_FRAME, GLASS_GLOW, GLASS_SHELL } from '@/components/map/glass'
import { getLenis } from '@/components/motion/MotionProvider'
import { cn } from '@/lib/utils'

export interface CarStickyBarProps {
  name: string
  image: string | null
  /** Short figures for the chips, e.g. "378 km range", "64.5 kWh". */
  chips: string[]
  priceLabel: string
  price: string
  /** The page's sections, in order, by element id. */
  sections: { id: string; label: string }[]
  /** A short line above the name, e.g. "Alektra · EV". */
  eyebrow?: string
}

/**
 * The car page's sticky bar: an ink-glass strip that takes the navbar's place
 * once the car's sheet has scrolled away. The first row names the car
 * with its key figures and price; the second is a tab per section of the page,
 * which glides there and lights up as each section passes under the bar.
 */
export function CarStickyBar({ name, image, chips, priceLabel, price, sections, eyebrow }: CarStickyBarProps) {
  const [shown, setShown] = React.useState(false)
  const [active, setActive] = React.useState(sections[0]?.id ?? '')
  // How far through the page the reader is, 0-1, for the hairline under the bar.
  const [progress, setProgress] = React.useState(0)
  // Where the active tab sits, for the pill that slides behind it.
  const [pill, setPill] = React.useState<{ left: number; width: number } | null>(null)
  const barRef = React.useRef<HTMLDivElement>(null)
  const tabsRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      // Shown once the bottom of the sheet (the first section) has passed under the navbar.
      const sheet = document.getElementById(sections[0]?.id ?? '')
      const barBottom = (barRef.current?.getBoundingClientRect().bottom ?? 140) + 120
      setShown(sheet ? sheet.getBoundingClientRect().bottom < 120 : window.scrollY > 600)
      // The current section: the last one whose top has reached the bar.
      let current = sections[0]?.id ?? ''
      for (const s of sections) {
        const el = document.getElementById(s.id)
        if (el && el.getBoundingClientRect().top <= barBottom) current = s.id
      }
      setActive(current)
      const max = document.documentElement.scrollHeight - window.innerHeight
      setProgress(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [sections])

  /*
    One bar at a time. While this bar is out the site navbar slides away
    (html[data-subbar], see globals.css) and this bar takes its place at the
    top; scrolling back up hides this bar and the navbar returns. The two
    stacked had covered a third of the screen on a phone.
  */
  React.useEffect(() => {
    document.documentElement.toggleAttribute('data-subbar', shown)
    return () => document.documentElement.removeAttribute('data-subbar')
  }, [shown])

  // Keep the active tab in view on narrow screens.
  React.useEffect(() => {
    const tab = tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`)
    const box = tabsRef.current
    if (!tab || !box) return
    setPill({ left: tab.offsetLeft, width: tab.offsetWidth })
    const left = tab.offsetLeft - box.clientWidth / 2 + tab.offsetWidth / 2
    box.scrollTo({ left, behavior: 'smooth' })
  }, [active])

  const go = (id: string) => (event: React.MouseEvent) => {
    const target = document.getElementById(id)
    if (!target) return
    event.preventDefault()
    const offset = -((barRef.current?.getBoundingClientRect().bottom ?? 180) + 16)
    const lenis = getLenis()
    if (lenis) lenis.scrollTo(target, { offset, duration: 1.1 })
    else window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY + offset, behavior: 'smooth' })
    history.replaceState(null, '', `#${id}`)
  }

  return (
    <div
      ref={barRef}
      aria-hidden={!shown}
      data-theme="dark"
      className={cn(
        // At the navbar's own height: the navbar is hidden whenever this is shown.
        'fixed inset-x-0 top-[10px] z-40 transition-[transform,opacity] duration-500 ease-out motion-reduce:transition-none lg:top-[14px]',
        shown ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-4 opacity-0',
      )}
    >
      {/*
        Black glass with a volt glow, the same material as the Map and Routes
        panels. It sits where the navbar was, so the swap reads as the navbar
        turning into the car's own bar rather than a second strip arriving.
      */}
      <div
        className={cn(
          'relative isolate mx-auto w-[min(1320px,calc(100%-24px))] overflow-hidden rounded-[24px] text-white',
          // The Map and Routes panels' black glass, so the site's dark panels read as one material.
          GLASS_SHELL,
          GLASS_FRAME,
        )}
      >
        <span aria-hidden="true" className={GLASS_GLOW} />
        <span aria-hidden="true" className={GLASS_EDGE} />
        {/* Row 1: the car */}
        <div className="flex items-center gap-3 px-3 pb-2 pt-2.5 sm:gap-4 sm:px-4">
          {image ? (
            <span className="relative h-10 w-14 shrink-0 overflow-hidden rounded-xl bg-white sm:h-12 sm:w-[76px]">
              <Image src={image} alt="" fill sizes="76px" className="object-contain p-1 mix-blend-multiply" />
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            {eyebrow ? (
              <p className="hidden truncate font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-volt sm:block">
                {eyebrow}
              </p>
            ) : null}
            <p className="line-clamp-2 font-display text-[15px] leading-tight text-white sm:line-clamp-1 sm:text-[20px]">{name}</p>
          </div>
          <div className="hidden items-center gap-1.5 lg:flex">
            {chips.map((chip) => (
              <span
                key={chip}
                className="rounded-full border border-volt/25 bg-volt/[0.08] px-3 py-1 font-mono text-[12px] font-medium text-volt"
              >
                {chip}
              </span>
            ))}
          </div>
          <div className="shrink-0 border-l border-white/10 pl-3 text-right sm:pl-5">
            <p className="hidden font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/45 sm:block">
              {priceLabel}
            </p>
            <p className="font-mono text-[12px] font-semibold tabular-nums text-white sm:text-[18px]">{price}</p>
          </div>
        </div>

        {/* Row 2: the sections, with a volt pill that slides to the current one */}
        <nav aria-label="Sections of this page" className="border-t border-white/[0.06]">
          <div
            ref={tabsRef}
            className="relative flex gap-1 overflow-x-auto px-2 py-1.5 [scrollbar-width:none] sm:px-3 [&::-webkit-scrollbar]:hidden"
          >
            {pill ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1.5 h-9 rounded-full bg-volt transition-[left,width] duration-500 ease-out motion-reduce:transition-none"
                style={{ left: pill.left, width: pill.width }}
              />
            ) : null}
            {sections.map((s) => {
              const on = s.id === active
              return (
                <a
                  key={s.id}
                  href={`#${s.id}`}
                  data-tab={s.id}
                  onClick={go(s.id)}
                  tabIndex={shown ? undefined : -1}
                  aria-current={on ? 'location' : undefined}
                  className={cn(
                    'relative inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13.5px] font-semibold transition-colors duration-300',
                    on ? 'text-ink' : 'text-white/60 hover:text-white',
                  )}
                >
                  {s.label}
                </a>
              )
            })}
          </div>
        </nav>

        {/* How far through the page: a volt hairline along the bottom edge */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.04]">
          <span
            className="block h-full origin-left bg-volt transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${progress})` }}
          />
        </span>
      </div>
    </div>
  )
}
