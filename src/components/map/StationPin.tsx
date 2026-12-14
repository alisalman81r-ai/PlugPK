// src/components/map/StationPin.tsx
'use client'

import * as React from 'react'

import { Zap } from '@/components/ui/icons'

import { FAST_CHARGER_KW } from '@/lib/charging'
import { gsap, prefersReduced } from '@/lib/gsap'

import { showsVerifiedBadge } from '@/lib/station-verification'
import { STATUS_LABEL, STATUS_PIN, stationStatus, type LiveStatus, type ShownStatus } from '@/lib/charger-status'

import { useIsoLayoutEffect } from './motion'
import type { Station } from '@/lib/types'
import { cn, getMaxPower } from '@/lib/utils'

/*
  ── Coloured by status now, then by speed ───────────────────────────────

  A pin takes the colour of the station's status now (stationStatus): green
  Available, blue Occupied, violet Reserved, grey Offline, red Out of service.
  That status is the host's own recent report or a booking running now
  (charger-status.ts), the same one the station page and the dock show — not a
  reading from the hardware, which plugpk does not have.

  A station with no current report keeps the speed look: ink for
  FAST_CHARGER_KW and up, white below, volt when selected.
*/

/** The station's status now, from its chargers' live views. */
export function pinStatus(station: Station): ShownStatus {
  return stationStatus(station.connectors.map((connector) => connector.live?.status))
}

type PinKind = 'fast' | 'standard'

function pinKind(station: Station): PinKind {
  const maxPower = station.connectors.length > 0 ? getMaxPower(station) : 0
  return maxPower >= FAST_CHARGER_KW ? 'fast' : 'standard'
}

const PIN_COLOR: Record<PinKind, string> = {
  fast: 'bg-ink',
  standard: 'bg-white ring-[1.5px] ring-inset ring-ink/35',
}

/**
 * The map legend, defined here rather than on the page.
 *
 * A legend that lists its own colours is a legend that goes stale the first
 * time a pin changes — and a wrong legend is worse than none, because the
 * reader trusts it. This reads the pin colours themselves.
 */
export const PIN_LEGEND: { key: PinKind; label: string; colorClass: string }[] = [
  { key: 'fast', label: `${FAST_CHARGER_KW} kW+`, colorClass: PIN_COLOR.fast },
  { key: 'standard', label: `Under ${FAST_CHARGER_KW} kW`, colorClass: PIN_COLOR.standard },
]

/** The status colours, in the legend's order. Read from STATUS_PIN so they cannot drift. */
export const STATUS_LEGEND: { key: LiveStatus; label: string; colorClass: string }[] = (
  ['available', 'occupied', 'reserved', 'offline', 'out-of-service'] as LiveStatus[]
).map((key) => ({ key, label: STATUS_LABEL[key], colorClass: STATUS_PIN[key].swatch }))

/** The marker's native tooltip and accessible name: what it is, how fast, its status, and whether plugpk checked it. */
export function pinTitle(station: Station): string {
  const maxPower = station.connectors.length > 0 ? getMaxPower(station) : 0
  const status = pinStatus(station)
  const parts = [maxPower > 0 ? `${station.name} — up to ${maxPower} kW` : station.name]
  if (status !== 'unknown') parts.push(STATUS_LABEL[status])
  if (showsVerifiedBadge(station)) parts.push('Verified by plugpk')
  return parts.join(' · ')
}

/**
 * page-map.js renderPins: every marker that appears pops its body in —
 * from { scale: 0.2, opacity: 0 }, 0.55s, back.out(2.2) — after a random
 * 0–0.15s when the pins were re-rendered for new data (load, a filter), at
 * once when a camera move regrouped them.
 */
// The same back.out(2.2) curve as a CSS linear() easing, built once.
let PIN_EASE: string | null = null
const pinEase = () => {
  if (PIN_EASE === null) {
    const ease = gsap.parseEase('back.out(2.2)')
    const stops = Array.from({ length: 41 }, (_, i) => +ease(i / 40).toFixed(4))
    PIN_EASE = typeof CSS !== 'undefined' && CSS.supports('animation-timing-function', `linear(${stops.join(',')})`) ? `linear(${stops.join(',')})` : 'cubic-bezier(.34,1.56,.64,1)'
  }
  return PIN_EASE
}

function usePinEntrance(ref: React.RefObject<HTMLElement>, force: boolean) {
  useIsoLayoutEffect(() => {
    const el = ref.current
    if (!el || prefersReduced() || typeof el.animate !== 'function') return
    // Web Animations rather than gsap.from: GSAP reads each new marker's computed
    // transform, and a marker not yet in the document is appended to <html> to do
    // it, forcing a full style recalc per pin (measured ~300ms on /map, 4x CPU).
    // This needs no reads; with no fill-forwards the CSS transform resumes after.
    const anim = el.animate([{ transform: 'scale(0.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], {
      duration: 550,
      delay: force ? Math.random() * 150 : 0,
      easing: pinEase(),
      fill: 'backwards',
    })
    return () => anim.cancel()
    // On mount only: a marker that stays is not popped again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/**
 * The verified mark on a map pin: a blue scalloped seal with a white tick, the
 * sign people already read as "verified". Small enough to sit on the pill's
 * corner without hiding the power figure; a white ring keeps it clear on any
 * pin colour or map tile.
 */
function BlueTick({ className }: { className?: string }) {
  return (
    <span className={cn('grid h-[17px] w-[17px] place-items-center rounded-full bg-white shadow-[0_1px_3px_rgba(11,12,14,.35)]', className)}>
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
        <path
          fill="#1D9BF0"
          d="M12 1.5l2.4 1.8 3-.3 1.2 2.8 2.8 1.2-.3 3L22.9 12l-1.8 2.4.3 3-2.8 1.2-1.2 2.8-3-.3L12 22.5l-2.4-1.8-3 .3-1.2-2.8-2.8-1.2.3-3L1.1 12l1.8-2.4-.3-3 2.8-1.2 1.2-2.8 3 .3z"
        />
        <path d="M7.6 12.3l3 3 5.8-6.2" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}

/** .mpin__body: transform .35s spring, background .25s, color .25s, box-shadow .3s. */
const PIN_BODY_TRANSITION =
  '[transition:transform_.35s_cubic-bezier(.34,1.56,.64,1),background-color_.25s,color_.25s,box-shadow_.3s,border-color_.25s]'

export interface StationPinProps {
  station: Station
  isSelected: boolean
  /** Its row in the station list is under the pointer: lift it and name it. */
  isHovered?: boolean
  /** Whether this pin arrived with new data (random delay) rather than a camera move. */
  force?: boolean
}

/**
 * The marker visual, shared by both map engines so a pin looks identical
 * whether the page is running on Google or the keyless fallback. Only the
 * surrounding <Marker> wrapper differs between them.
 *
 * The pill carries peak power, so the map answers "how fast" without
 * anything having to be opened. Ink for 60 kW+, white for slower, volt for the
 * one that is selected — the design's one volt moment on the map.
 */
export function StationPin({ station, isSelected, isHovered = false, force = true }: StationPinProps) {
  const bodyRef = React.useRef<HTMLSpanElement>(null)
  usePinEntrance(bodyRef, force)
  const maxPower = station.connectors.length > 0 ? getMaxPower(station) : 0
  const fast = pinKind(station) === 'fast'
  const verified = showsVerifiedBadge(station)
  const status = pinStatus(station)
  const tone = status === 'unknown' ? null : STATUS_PIN[status]

  const body = tone
    ? cn(
        tone.body,
        'text-white',
        isSelected
          ? 'shadow-[0_0_0_4px_rgba(255,255,255,.9),0_0_0_6px_#0B0C0E,0_14px_26px_-10px_rgba(11,12,14,.6)]'
          : isHovered
            ? 'shadow-[0_0_0_4px_rgba(255,255,255,.75),0_14px_26px_-10px_rgba(11,12,14,.6)]'
            : 'shadow-[0_8px_18px_-8px_rgba(11,12,14,.6)]',
      )
    : isSelected
    ? 'bg-volt text-ink border-ink shadow-[0_0_0_4px_rgba(212,255,58,.45),0_0_0_6px_#0B0C0E,0_14px_26px_-10px_rgba(11,12,14,.6)]'
    : isHovered
      ? 'bg-ink text-white border-ink shadow-[0_0_0_4px_rgba(212,255,58,.55),0_14px_26px_-10px_rgba(11,12,14,.6)]'
      : fast
      ? 'bg-ink text-white border-ink shadow-[0_8px_18px_-8px_rgba(11,12,14,.6)]'
      : 'bg-white text-ink border-ink/30 shadow-[0_8px_18px_-10px_rgba(11,12,14,.45)]'

  return (
    <span
      className={cn(
        'group relative flex cursor-pointer flex-col items-center pb-2',
        // Shadows rather than filter: drop-shadow — a filter on every pin is
        // repainted on every frame of a pan; a box-shadow is not.
        'origin-bottom transition-transform duration-[350ms] ease-spring motion-reduce:transition-none',
        isSelected
          ? '-translate-y-[3px] scale-[1.12]'
          : isHovered
            ? '-translate-y-[5px] scale-[1.14]'
            : 'hover:-translate-y-[3px] hover:scale-[1.06]',
      )}
    >
      {/* The station's name, raised above the selected pin. */}
      <span
        className={cn(
          'pointer-events-none absolute bottom-[calc(100%+6px)] left-1/2 max-w-[220px] -translate-x-1/2 truncate whitespace-nowrap',
          'rounded-full bg-ink px-3 py-1.5 text-xs font-semibold leading-tight text-white shadow-e2',
          'transition-[opacity,transform] duration-200 motion-reduce:transition-none',
          isSelected || isHovered ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
        )}
      >
        {station.name}
      </span>

      <span
        ref={bodyRef}
        className={cn(
          'relative flex h-8 items-center gap-[5px] rounded-full border-[1.5px] pl-[4px] pr-[11px]',
          PIN_BODY_TRANSITION,
          body,
        )}
      >
        <span
          className={cn(
            'grid h-[23px] w-[23px] shrink-0 place-items-center rounded-full',
            tone ? 'bg-white/20 text-white' : isSelected ? 'bg-ink text-volt' : fast ? 'bg-volt/[0.14] text-volt' : 'bg-chalk text-ink',
          )}
        >
          <Zap size={12} className="fill-current" aria-hidden="true" />
        </span>
        {maxPower > 0 ? (
          <span className="font-mono text-[13px] font-bold leading-none tracking-[-0.01em]">
            {maxPower}
            <span className="ml-0.5 text-[10.5px] font-semibold opacity-70">kW</span>
          </span>
        ) : null}
        {/* Checked by the plugpk team: a blue tick on the pill's corner. The
            station page and preview card keep the character with the board. */}
        {verified ? <BlueTick className="pointer-events-none absolute -right-[7px] -top-[7px]" /> : null}
        {/* A turned square under the pill, so the pin points at its coordinate. */}
        <span
          aria-hidden="true"
          className={cn(
            'absolute -bottom-[6px] left-1/2 -ml-[5px] h-2.5 w-2.5 rotate-45 rounded-br-[3px] border-b-[1.5px] border-r-[1.5px]',
            tone ? tone.tail : isSelected ? 'border-ink bg-volt' : fast ? 'border-ink bg-ink' : 'border-ink/30 bg-white',
          )}
        />
      </span>
    </span>
  )
}

/** Pins that would overlap, merged into one bubble with a count; a click zooms in. */
export function ClusterPin({ count, force = true }: { count: number; force?: boolean }) {
  const bodyRef = React.useRef<HTMLSpanElement>(null)
  usePinEntrance(bodyRef, force)
  return (
    <span
      ref={bodyRef}
      className={cn(
        'flex h-9 cursor-pointer items-center gap-[7px] rounded-full bg-ink pl-[6px] pr-[14px] text-white',
        'shadow-[0_0_0_5px_rgba(11,12,14,.12),0_10px_22px_-8px_rgba(11,12,14,.6)]',
        // .mpin:hover .mpin__body: translateY(-3px) scale(1.06), on the body's own transition.
        'origin-bottom hover:-translate-y-[3px] hover:scale-[1.06] motion-reduce:transition-none',
        PIN_BODY_TRANSITION,
      )}
    >
      <span className="grid h-[25px] w-[25px] place-items-center rounded-full bg-volt text-ink">
        <Zap size={12} className="fill-current" aria-hidden="true" />
      </span>
      <span className="font-mono text-[15px] font-bold leading-none">{count}</span>
      <span className="font-mono text-[10.5px] font-semibold leading-none text-white/70">stations</span>
    </span>
  )
}

/** page-map.css .mme::before: a ring that grows (scale .3 → 1.6) and fades, 2.2s e-out, forever. */
const MME_KEYFRAMES = '@keyframes mme{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}'

/** The pulsing dot marking the visitor's own position. */
export function UserLocationPin() {
  return (
    <span className="relative flex h-[22px] w-[22px] items-center justify-center">
      <style>{MME_KEYFRAMES}</style>
      <span
        aria-hidden="true"
        className="absolute -inset-2.5 animate-[mme_2.2s_cubic-bezier(.16,1,.3,1)_infinite] rounded-full border border-ink/25 bg-volt/50 motion-reduce:animate-none"
      />
      <span className="relative h-3.5 w-3.5 rounded-full border-[3px] border-white bg-ink shadow-[0_0_0_1.5px_#0B0C0E]" />
    </span>
  )
}
