// src/components/route/BatterySlider.tsx
'use client'

import * as React from 'react'

import { gsap, prefersReduced } from '@/lib/gsap'
import { RANGE_DERATE } from '@/lib/route-plan'
import type { EVModel } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface BatterySliderProps {
  value: number
  onChange: (value: number) => void
  className?: string
  /** Supplied by the form so the remaining-range estimate can be shown. */
  vehicle?: EVModel | null
}

const TICKS = [0, 25, 50, 75, 100]

type Level = 'ok' | 'mid' | 'low'

/** The battery's colour: volt when healthy, amber when middling, ember when low. */
const LEVEL: Record<Level, { fill: string; pct: string }> = {
  ok: { fill: '#D4FF3A', pct: 'text-volt' },
  mid: { fill: '#FFB020', pct: 'text-amber-300' },
  low: { fill: '#FF5A1F', pct: 'text-[#FF8A5C]' },
}

function levelOf(value: number): Level {
  if (value < 20) return 'low'
  if (value < 40) return 'mid'
  return 'ok'
}

/**
 * The starting charge, drawn as a battery on the route planner's black glass:
 * a dark cell with a hatched fill in the level's colour, a white thumb with a
 * volt grip, a nub at the end, and tap targets for the quarter marks.
 */
export function BatterySlider({ value, onChange, className, vehicle }: BatterySliderProps) {
  const level = levelOf(value)
  const tone = LEVEL[level]
  const p = Math.max(0, Math.min(100, value)) / 100
  // The same derate the planner uses (RANGE_DERATE in lib/route-plan), so the
  // figure here and the plan that follows agree.
  const estimatedRange = vehicle ? Math.round((vehicle.rangeKm * RANGE_DERATE * value) / 100) : null

  /*
    page-routes.js, the battery slider:
    - dragging nudges the big figure 6px from the direction it moved and
      springs it back (back.out(3), .35s)
    - letting go (the input's native change event) runs the shine across the
      fill (battShine: 1.4s on the --e-out curve)
    - a quarter-mark tap counts the level there over .6s (power3.out), then
      shines
    All of it is skipped under reduced motion, where values just set.
  */
  const numRef = React.useRef<HTMLSpanElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const shineRef = React.useRef<HTMLElement>(null)
  const lastSoc = React.useRef(value)
  const tickTween = React.useRef<gsap.core.Tween | null>(null)
  const onChangeRef = React.useRef(onChange)
  onChangeRef.current = onChange

  React.useEffect(() => {
    lastSoc.current = value
  }, [value])

  const shine = React.useCallback(() => {
    const el = shineRef.current
    if (!el || prefersReduced() || typeof el.animate !== 'function') return
    el.getAnimations().forEach((a) => a.cancel())
    el.animate([{ translate: '-120% 0' }, { translate: '300% 0' }], {
      duration: 1400,
      easing: 'cubic-bezier(.16,1,.3,1)',
    })
  }, [])

  React.useEffect(() => {
    const input = inputRef.current
    if (!input) return
    input.addEventListener('change', shine)
    return () => input.removeEventListener('change', shine)
  }, [shine])

  React.useEffect(() => () => void tickTween.current?.kill(), [])

  const onInput = (next: number) => {
    tickTween.current?.kill()
    if (!prefersReduced() && next !== lastSoc.current && numRef.current) {
      gsap.fromTo(numRef.current, { y: next > lastSoc.current ? 6 : -6 }, { y: 0, duration: 0.35, ease: 'back.out(3)' })
    }
    lastSoc.current = next
    onChange(next)
  }

  const onTick = (to: number) => {
    tickTween.current?.kill()
    if (prefersReduced()) {
      onChange(to)
      return
    }
    const o = { v: value }
    tickTween.current = gsap.to(o, {
      v: to,
      duration: 0.6,
      ease: 'power3.out',
      onUpdate: () => onChangeRef.current(Math.round(o.v)),
      onComplete: () => {
        onChangeRef.current(to)
        shine()
      },
    })
  }

  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-end justify-between gap-3">
        <span className="text-[13px] text-white/55">
          Leaving with
          {level === 'low' ? <span className={cn('ml-1.5 font-semibold', tone.pct)}>· low battery</span> : null}
        </span>
        <output aria-hidden="true" className={cn('font-mono text-[30px] font-semibold leading-[0.9] tracking-[-0.04em] tabular-nums [transition:color_.3s]', tone.pct)}>
          <span ref={numRef} className="inline-block">
            {value}
          </span>
          %
        </output>
      </div>

      <div
        className={cn(
          'relative mr-2.5 mt-2.5 h-11 rounded-[14px] border border-white/15',
          'bg-white/[0.04] bg-[radial-gradient(rgba(255,255,255,.07)_1px,transparent_1.5px)] bg-[length:10px_10px]',
          'has-[:focus-visible]:border-volt/60 has-[:focus-visible]:shadow-[0_0_0_3px_rgba(212,255,58,.22)]',
        )}
      >
        <div
          aria-hidden="true"
          className="absolute bottom-1 left-1 top-1 overflow-hidden rounded-[10px] [transition:background-color_.3s]"
          style={{
            width: `calc(9px + (100% - 18px) * ${p})`,
            backgroundColor: tone.fill,
            backgroundImage: 'repeating-linear-gradient(115deg, transparent 0 14px, rgba(255,255,255,.28) 14px 16px)',
            boxShadow: `0 0 18px -4px ${tone.fill}`,
          }}
        >
          {/* .batt__shine: parked off the left edge until a change sweeps it across. */}
          <i
            ref={shineRef}
            className="absolute inset-y-0 left-0 w-2/5 bg-[linear-gradient(90deg,transparent,rgba(255,255,255,.55),transparent)] [translate:-120%_0]"
          />
        </div>
        <input
          ref={inputRef}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(event) => onInput(Number(event.target.value))}
          aria-label="Battery charge at the start"
          aria-valuetext={`${value} percent${level === 'low' ? ', low battery' : ''}`}
          className={cn(
            'absolute inset-1 m-0 h-[calc(100%-8px)] w-[calc(100%-8px)] cursor-grab touch-pan-y appearance-none bg-transparent outline-none active:cursor-grabbing',
            '[&::-webkit-slider-runnable-track]:h-full [&::-webkit-slider-runnable-track]:bg-transparent',
            '[&::-webkit-slider-thumb]:h-full [&::-webkit-slider-thumb]:w-[16px] [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-[8px] [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_4px_14px_-2px_rgba(0,0,0,.6)] [&::-webkit-slider-thumb]:[transition:transform_.25s_cubic-bezier(.34,1.56,.64,1)] active:[&::-webkit-slider-thumb]:scale-x-125',
            '[&::-webkit-slider-thumb]:[background-image:linear-gradient(90deg,transparent_5px,#0B0C0E_5px_7px,transparent_7px_9px,#0B0C0E_9px_11px,transparent_11px)] [&::-webkit-slider-thumb]:[background-position:center] [&::-webkit-slider-thumb]:[background-repeat:no-repeat] [&::-webkit-slider-thumb]:[background-size:100%_14px]',
            '[&::-moz-range-track]:h-full [&::-moz-range-track]:bg-transparent',
            '[&::-moz-range-thumb]:h-full [&::-moz-range-thumb]:w-[16px] [&::-moz-range-thumb]:rounded-[8px] [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:shadow-[0_4px_14px_-2px_rgba(0,0,0,.6)]',
          )}
        />
        <span aria-hidden="true" className="absolute -right-[8px] top-1/2 -mt-2 h-4 w-[5px] rounded-r-[4px] bg-white/30" />
      </div>

      <div className="mr-2.5 mt-0.5 flex justify-between">
        {TICKS.map((tick, i) => (
          <button
            key={tick}
            type="button"
            onClick={() => onTick(tick)}
            aria-label={`Set battery to ${tick}%`}
            className={cn(
              'h-9 min-w-10 rounded-[10px] px-1 font-mono text-[11.5px] [transition:color_.2s,background-color_.2s] hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
              i === 0 && '-ml-2.5',
              i === TICKS.length - 1 && '-mr-3.5',
              value === tick ? 'font-bold text-volt' : 'font-medium text-white/35',
            )}
          >
            {tick}%
          </button>
        ))}
      </div>

      {estimatedRange !== null ? (
        <p className="font-mono text-[12px] text-white/45">
          About <b className="font-semibold text-white">{estimatedRange} km</b> at motorway speeds (rated{' '}
          {Math.round(((vehicle?.rangeKm ?? 0) * value) / 100)} km)
        </p>
      ) : null}
    </div>
  )
}
