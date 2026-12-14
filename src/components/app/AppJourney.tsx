// src/components/app/AppJourney.tsx
'use client'

import Image from 'next/image'
import Link from 'next/link'
import * as React from 'react'

import { Eyebrow, H2_CLASS, Hl, LEAD_CLASS, WRAP } from '@/components/v2/ui'
import { cn } from '@/lib/utils'

import { AppIcon } from './app-icons'
import s from './app.module.css'

/**
 * The four app screens as one drive down the page (#screens).
 *
 * A road winds from the section head past each screen to a charger, and a car
 * drives it as the reader scrolls. The car is tied to scroll position, not to
 * time: it sits where the road crosses a fixed line across the viewport
 * (LINE), so it stays in view the whole way down, reverses when the reader
 * scrolls up and stops when they stop. It steers with the road and leaves a
 * volt trail, and each screen lights as the car reaches it. The car rides a
 * sticky pin on that line (.carTrack), so the browser holds it there itself,
 * in step with the scroll even where scrolling runs off the main thread (a
 * Mac, natively scrolled); the script only steers it across the road. That is
 * what lets it hold perfectly still against the charger below.
 *
 * At the charger the page holds (a sticky scene inside a tall stage): the car
 * plugs in and, as the reader keeps scrolling, charges from 20% to 80% with
 * the energy and range added counting up. Then it unplugs and drives on down
 * the road into the features below. The car "parks" by driving down a straight, unseen
 * stretch of road at exactly the scroll speed, so it never leaves the road.
 *
 * The road is drawn from the laid-out page and rebuilt when the section
 * changes size: on a desktop, gentle S-curves down the gutter beside each
 * screen and between them, every joint vertical, so no bend is sharp; on a
 * phone, a straight rail down the left edge.
 *
 * Every figure on the cards is the one on that screen (screen-1…4.jpeg); the
 * station is the app's example listing and the charge is an example, and both
 * say so.
 */

/** Where on the viewport the car rides, as a fraction of its height. */
const LINE = 0.52
/** The charge the example starts from and stops at, %. */
const FROM = 20
const TO = 80
/** BMW i4, as on the screens. */
const BATTERY_KWH = 67.1
const RANGE_KM = 514

interface Chapter {
  key: string
  step: string
  label: string
  src: string
  alt: string
  title: React.ReactNode
  body: string
  proof: React.ReactNode
}

const MONO = 'font-mono tabular-nums'

function Stat({ value, unit, label }: { value: string; unit?: string; label: string }) {
  return (
    <div className="rounded-2xl border border-ink/[0.07] bg-[#FAF9F6] px-3.5 py-3">
      <p className={cn(MONO, 'text-[19px] font-semibold leading-none text-ink')}>
        {value}
        {unit ? <span className="ml-1 text-[12px] font-medium text-muted">{unit}</span> : null}
      </p>
      <p className="mt-1.5 text-[12.5px] text-muted">{label}</p>
    </div>
  )
}

function ProofHead({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/45">{children}</p>
      {aside}
    </div>
  )
}

const CHAPTERS: Chapter[] = [
  {
    key: 'home',
    step: '01',
    label: 'Home',
    src: '/images/app/screen-1.jpeg',
    alt: "plugpk app home screen headed 'Find EV Chargers in Pakistan'. It shows a search bar for a city, area or charger, the user's car (a BMW i4 with 514 km range, 67.1 kWh battery and 180 kW DC peak) and the nearest location, Islamabad.",
    title: (
      <>
        Find EV chargers <Hl>in Pakistan</Hl>
      </>
    ),
    body: 'Search a city, area or charger, or start from the chargers near you. The car you drive sits on the home screen with its real figures, so every answer in the app is worked out for it.',
    proof: (
      <>
        <ProofHead aside={<span className="text-[12.5px] text-muted">Near Islamabad</span>}>Your car</ProofHead>
        <p className="mb-3 font-display text-[22px] leading-none text-ink">BMW i4</p>
        <div className="grid grid-cols-3 gap-2">
          <Stat value="514" unit="km" label="Range" />
          <Stat value="67.1" unit="kWh" label="Battery" />
          <Stat value="180" unit="kW" label="DC peak" />
        </div>
      </>
    ),
  },
  {
    key: 'station',
    step: '02',
    label: 'Charger',
    src: '/images/app/screen-2.jpeg',
    alt: "plugpk station screen headed 'Track. Navigate. Charge. Anywhere.' It shows Blue Area EV Station, labelled as an example listing, with 4 of 4 ports free, CCS2 at 150 kW and Type 2 at 22 kW, and a Directions button.",
    title: (
      <>
        Track. Navigate. <Hl>Charge. Anywhere.</Hl>
      </>
    ),
    body: 'Open any charger to see the ports free on each connector as reported, its peak power and what drivers say. Get directions, save it, share it, review it or report a problem.',
    proof: (
      <>
        <ProofHead
          aside={
            <span className="rounded-full border border-[#FFE0A3] bg-[#FFF6E3] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8A5300]">
              Example listing
            </span>
          }
        >
          Charger
        </ProofHead>
        <p className="font-display text-[22px] leading-none text-ink">Blue Area EV Station</p>
        <p className="mb-3 mt-1.5 text-[13px] text-muted">Jinnah Avenue, Blue Area, Islamabad</p>
        <div className="grid grid-cols-3 gap-2">
          <Stat value="4/4" label="Ports free" />
          <Stat value="150" unit="kW" label="Peak" />
          <Stat value="4.0" label="3 reviews" />
        </div>
        <ul className="mt-2 divide-y divide-ink/[0.06] rounded-2xl border border-ink/[0.07] bg-[#FAF9F6]">
          {[
            { name: 'CCS2', spec: '150 kW · DC fast' },
            { name: 'Type 2', spec: '22 kW · AC' },
          ].map((c) => (
            <li key={c.name} className="flex items-center justify-between px-3.5 py-2.5 text-[13.5px]">
              <span>
                <b className="font-semibold text-ink">{c.name}</b>
                <span className="ml-2 text-muted">{c.spec}</span>
              </span>
              <span className={cn(MONO, 'text-[12.5px] text-volt-ink')}>2/2 free</span>
            </li>
          ))}
        </ul>
      </>
    ),
  },
  {
    key: 'route',
    step: '03',
    label: 'Route planner',
    src: '/images/app/screen-3.jpeg',
    alt: "plugpk route planner headed 'Plan journeys around your range.' It shows a trip from Islamabad to Lahore, a BMW i4 leaving at 53%, 376 km by road with 188 km left before a 10% reserve, and a Plan this route button.",
    title: (
      <>
        Plan journeys <Hl>around your range</Hl>
      </>
    ),
    body: 'Pick two cities, your car and your charge when you leave. The planner works from the range you can really use on the motorway, places the charging stops and keeps a 10% reserve for arrival.',
    proof: (
      <>
        <ProofHead aside={<span className={cn(MONO, 'text-[12.5px] font-semibold text-volt-ink')}>376 km</span>}>Route</ProofHead>
        <div className="mb-3 flex items-center gap-3 font-display text-[20px] leading-none text-ink">
          <span>Islamabad</span>
          <span aria-hidden="true" className="h-px flex-1 bg-[linear-gradient(90deg,rgba(63,82,0,.7),rgba(63,82,0,.12))]" />
          <span>Lahore</span>
        </div>
        <div className="rounded-2xl border border-ink/[0.07] bg-[#FAF9F6] px-3.5 py-3">
          <div className="flex items-center justify-between text-[12.5px] text-muted">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em]">Leaving on</span>
            <span className={cn(MONO, 'text-[15px] font-semibold text-ink')}>53%</span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-ink/[0.08]">
            <span className="block h-full w-[53%] rounded-full bg-volt shadow-[inset_0_0_0_1px_rgba(11,12,14,.12)]" />
          </div>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted">
          376 km by road. About <b className="font-semibold text-ink">188 km</b> of usable motorway range before your 10% reserve.
        </p>
      </>
    ),
  },
  {
    key: 'account',
    step: '04',
    label: 'Account',
    src: '/images/app/screen-4.jpeg',
    alt: "plugpk account screen headed 'Take control of your EV journey.' It shows the account's saved stations, routes and clubs, and the owner's BMW i4 with its range, battery and DC peak.",
    title: (
      <>
        Take control of <Hl>your EV journey</Hl>
      </>
    ),
    body: 'Saved stations and routes, your clubs, reviews and posts, and the car you drive, all in one account. Change the car and every route and charge time follows it.',
    proof: (
      <>
        <ProofHead>In your account</ProofHead>
        <ul className="flex flex-wrap gap-1.5">
          {['Saved stations', 'Saved routes', 'My clubs', 'My reviews', 'Dark theme'].map((item) => (
            <li key={item} className="rounded-full border border-ink/10 bg-[#FAF9F6] px-3 py-1.5 text-[13px] text-ink/75">
              {item}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-ink/[0.07] bg-[#FAF9F6] px-3.5 py-3">
          <span className="text-[13.5px] text-muted">
            Your car <b className="ml-1 font-semibold text-ink">BMW i4</b>
          </span>
          <span className={cn(MONO, 'text-[12.5px] text-muted')}>514 km · 67.1 kWh · 180 kW</span>
        </div>
      </>
    ),
  },
]

/* ── The car ─────────────────────────────────────────────────────────────
   Seen from above, nose to +x, centred on the origin, so it can be placed on
   the road and turned to the road's heading. Black, with the plugpk bolt in volt on the roof.
   Lights off. */
function CarGlyph() {
  return (
    <>
      <defs>
        <linearGradient id="aj-body" x1="0" y1="-1" x2="0" y2="1" gradientUnits="objectBoundingBox">
          <stop offset="0" stopColor="#3A3F46" />
          <stop offset=".5" stopColor="#1F2328" />
          <stop offset="1" stopColor="#101215" />
        </linearGradient>
        <filter id="aj-soft" x="-50%" y="-80%" width="200%" height="260%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      {/* shadow, and a volt halo that breathes while it charges */}
      <ellipse cx="2" cy="3" rx="34" ry="19" fill="rgba(11,12,14,.3)" filter="url(#aj-soft)" />
      <ellipse className={s.carHalo} cx="0" cy="0" rx="44" ry="30" fill="rgba(212,255,58,.55)" filter="url(#aj-soft)" />
      {/* wheels */}
      {[-17, 17].map((x) =>
        [-15.5, 15.5].map((y) => <rect key={`${x}${y}`} x={x - 5} y={y - 2} width="10" height="4" rx="1.5" fill="#15181B" />),
      )}
      {/* body */}
      <rect x="-30" y="-14" width="60" height="28" rx="11" fill="url(#aj-body)" stroke="#000" strokeWidth=".8" />
      <path d="M14 -9 Q24 0 14 9" fill="none" stroke="#454B53" strokeWidth=".9" />
      {/* glass and roof */}
      <path d="M3 -11 Q12 0 3 11 L-1 9 Q4 0 -1 -9 Z" fill="#56636B" />
      <rect x="-15" y="-10" width="14" height="20" rx="4" fill="#2A2E34" />
      <path d="M-16 -9 Q-21 0 -16 9 L-19 10 Q-25 0 -19 -10 Z" fill="#56636B" />
      {/* plugpk bolt on the roof */}
      <path d="M-6.4 -5 -10.4 1h3l-1 4.6L-4 -1h-3z" fill="#D4FF3A" />
      {/* mirrors */}
      <ellipse cx="5" cy="-15" rx="2.6" ry="1.6" fill="#101215" />
      <ellipse cx="5" cy="15" rx="2.6" ry="1.6" fill="#101215" />
      {/* lights, switched off */}
      <rect x="26.5" y="-11" width="3" height="5" rx="1.4" fill="#4A5058" />
      <rect x="26.5" y="6" width="3" height="5" rx="1.4" fill="#4A5058" />
      <rect x="-30.5" y="-10.5" width="2.4" height="5" rx="1" fill="#4A1E1B" />
      <rect x="-30.5" y="5.5" width="2.4" height="5" rx="1" fill="#4A1E1B" />
      {/* the charging port, rear right */}
      <rect x="-22" y="-14.6" width="4" height="2" rx=".8" fill="#D4FF3A" fillOpacity=".7" />
    </>
  )
}

/**
 * One drawn stretch of road: the bed and the lane line. Static once built.
 * The trail over it is drawn by the script in short pieces (see TRAIL_PIECE).
 */
function RoadPiece({ n }: { n: number }) {
  return (
    <>
      <path data-bed={n} className={s.roadBed} />
      <path data-lane={n} className={s.roadLane} />
    </>
  )
}

/**
 * The trail is drawn in pieces this long (px of road), and each frame only the
 * piece the car is on changes. Drawn as one path, every frame changed the
 * whole road's outline: the browser repainted all ~5,800px of it, with the
 * screens and shadows over it — measured, 1512 x 5788 px repainted on every
 * scroll frame. Safari repaints on the CPU, so on a MacBook that was the lag
 * on /app. A piece is ~150px, so a frame now repaints about that much.
 */
const TRAIL_PIECE = 150
const SVG_NS = 'http://www.w3.org/2000/svg'

type State = 'arriving' | 'charging' | 'charged' | 'leaving'

export function AppJourney() {
  const rootRef = React.useRef<HTMLElement>(null)
  const svgRef = React.useRef<SVGSVGElement>(null)
  const headRef = React.useRef<HTMLDivElement>(null)
  const listRef = React.useRef<HTMLOListElement>(null)
  const stageRef = React.useRef<HTMLDivElement>(null)
  const trackRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const root = rootRef.current
    const svg = svgRef.current
    const head = headRef.current
    const list = listRef.current
    const stage = stageRef.current
    const track = trackRef.current
    if (!root || !svg || !head || !list || !stage || !track) return

    const q = <T extends Element>(el: ParentNode, sel: string) => el.querySelector<T>(sel)!
    const pieces = [0, 1].map((n) => ['bed', 'lane'].map((k) => q<SVGPathElement>(svg, `[data-${k}="${n}"]`)))
    const glowBox = q<SVGGElement>(svg, '[data-trail-glows]')
    const lineBox = q<SVGGElement>(svg, '[data-trail-lines]')
    const glowDefs = q<SVGDefsElement>(svg, '[data-glow-defs]')
    /** A piece of trail: the stretch of road it covers, its drawn length, its glow and line. */
    interface TrailPiece {
      from: number
      to: number
      len: number
      els: SVGPathElement[]
      shown: number
    }
    let trail: TrailPiece[] = []
    const full = q<SVGPathElement>(svg, '[data-full]')
    const car = q<HTMLElement>(track, '[data-car]')
    const bay = q<HTMLElement>(track, '[data-bay]')
    const chapters = [...list.querySelectorAll<HTMLElement>('[data-chapter]')]
    const cable = [...stage.querySelectorAll<SVGPathElement>('[data-cable]')]
    const pctEls = [...stage.querySelectorAll<HTMLElement>('[data-pct]')]
    const kwhEl = q<HTMLElement>(stage, '[data-kwh]')
    const kmEl = q<HTMLElement>(stage, '[data-km]')
    const barEl = q<HTMLElement>(stage, '[data-bar]')
    const statusEl = q<HTMLElement>(stage, '[data-status]')
    const desktop = window.matchMedia('(min-width: 1024px)')

    // The road sampled every STEP px: position, and the furthest y reached so far,
    // which is what the scroll line is matched against.
    const STEP = 3
    let xs = new Float32Array(0)
    let ys = new Float32Array(0)
    let reach = new Float32Array(0)
    let total = 0
    let parkAt = 0 // road length at the charger
    let dwell = 0 // the unseen straight the car "parks" on while it charges
    let marks: number[] = []
    let scale = 1
    let lineY = 0 // the scroll line, px from the viewport top (the car's sticky top)

    const lengthAtY = (y: number) => {
      const n = reach.length
      if (!n || y <= reach[0]!) return 0
      if (y >= reach[n - 1]!) return total
      let lo = 0
      let hi = n - 1
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        if (reach[mid]! < y) lo = mid
        else hi = mid
      }
      const span = reach[hi]! - reach[lo]!
      return Math.min(total, (lo + (span > 0 ? (y - reach[lo]!) / span : 0)) * STEP)
    }
    const pointAt = (l: number): [number, number] => {
      const n = xs.length
      const i = Math.max(0, Math.min(n - 1, l / STEP))
      const a = Math.floor(i)
      const b = Math.min(n - 1, a + 1)
      const f = i - a
      return [xs[a]! + (xs[b]! - xs[a]!) * f, ys[a]! + (ys[b]! - ys[a]!) * f]
    }

    const build = () => {
      const vh = window.innerHeight
      const cy = Math.round(vh * LINE)
      lineY = cy
      dwell = Math.round(vh * 1.1)
      // the stage: one screen to hold the scene, plus the scroll the charge takes
      stage.style.height = `${vh + dwell}px`
      stage.style.setProperty('--vh', `${vh}px`)
      stage.style.setProperty('--cy', `${cy}px`)
      // the car's sticky pin rides the same line as the scene
      track.style.setProperty('--cy', `${cy}px`)

      const box = svg.getBoundingClientRect()
      const w = box.width
      const h = box.height
      if (!w || !h) return
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
      const rel = (r: DOMRect) => ({ l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top })
      const f = (n: number) => n.toFixed(1)
      const headR = rel(head.getBoundingClientRect())
      const stageR = rel(stage.getBoundingClientRect())
      const wide = desktop.matches
      scale = wide ? 1.15 : 0.72

      let d = ''
      let px = 0
      let py = 0
      let cx = 0
      const mids: number[] = []

      if (wide) {
        chapters.forEach((ch, i) => {
          const c = rel(ch.getBoundingClientRect())
          const screen = rel(ch.querySelector('[data-screen]')!.getBoundingClientRect())
          const copy = rel(ch.querySelector('[data-copy]')!.getBoundingClientRect())
          const [inL, inR] = screen.l < copy.l ? [screen.r, copy.l] : [copy.r, screen.l]
          const gx = (inL + inR) / 2
          if (i === 0) d = `M${f(gx)} ${f(headR.b + 24)} L${f(gx)} ${f(c.t)}`
          else {
            // between screens: one S, vertical at both ends, so the joints are smooth
            const k = (c.t - py) / 2
            d += ` C${f(px)} ${f(py + k)} ${f(gx)} ${f(c.t - k)} ${f(gx)} ${f(c.t)}`
          }
          // beside the screen: a gentle sway within the gutter
          const sway = (i % 2 ? -1 : 1) * Math.max(0, Math.min(30, (inR - inL) / 2 - 40))
          const mid = (c.t + c.b) / 2
          const k = (c.b - c.t) / 4
          d += ` C${f(gx)} ${f(c.t + k)} ${f(gx + sway)} ${f(mid - k)} ${f(gx + sway)} ${f(mid)}`
          d += ` C${f(gx + sway)} ${f(mid + k)} ${f(gx)} ${f(c.b - k)} ${f(gx)} ${f(c.b)}`
          mids.push(c.t + (c.b - c.t) * 0.42)
          px = gx
          py = c.b
        })
        cx = w / 2
      } else {
        // phones: a rail down the left edge of the chapters
        cx = rel(list.getBoundingClientRect()).l + 15
        d = `M${f(cx)} ${f(headR.b + 16)}`
        px = cx
        py = headR.b + 16
        chapters.forEach((ch) => {
          const c = rel(ch.getBoundingClientRect())
          mids.push(c.t + (c.b - c.t) * 0.3)
        })
      }

      // down to the charger: the car stops level with the scroll line as the stage pins
      const parkY = stageR.t + cy
      const k = (parkY - py) / 2
      const toPark = ` C${f(px)} ${f(py + k)} ${f(cx)} ${f(parkY - k)} ${f(cx)} ${f(parkY)}`
      const pre = d + toPark
      // after the charge, on down the road and out into the features below
      const exitY = h + 160
      const post = `M${f(cx)} ${f(parkY + dwell)} L${f(cx)} ${f(exitY)}`
      const all = `${pre} L${f(cx)} ${f(parkY + dwell)} L${f(cx)} ${f(exitY)}`

      ;[pre, post].forEach((pd, n) => pieces[n]!.forEach((p) => p.setAttribute('d', pd)))
      full.setAttribute('d', all)

      // Sample the road in JS rather than with getPointAtLength: the browser walks
      // the path from its start on every call, so ~2,000 calls cost seconds on load
      // (measured 2.7s of main thread on /app). The path is only M, L and absolute C,
      // so it is flattened here into a fine polyline and resampled every STEP px.
      const nums = all.match(/[MLC]|-?\d+(?:\.\d+)?/g) ?? []
      const fx: number[] = []
      const fy: number[] = []
      let ox = 0
      let oy = 0
      for (let t = 0; t < nums.length; ) {
        const cmd = nums[t++]
        const v = () => Number(nums[t++])
        if (cmd === 'M' || cmd === 'L') {
          ox = v()
          oy = v()
          fx.push(ox)
          fy.push(oy)
        } else if (cmd === 'C') {
          const [x1, y1, x2, y2, x3, y3] = [v(), v(), v(), v(), v(), v()]
          for (let s = 1; s <= 48; s++) {
            const u = s / 48
            const m = 1 - u
            const a = m * m * m
            const b = 3 * m * m * u
            const c = 3 * m * u * u
            const e = u * u * u
            fx.push(a * ox + b * x1 + c * x2 + e * x3)
            fy.push(a * oy + b * y1 + c * y2 + e * y3)
          }
          ox = x3
          oy = y3
        }
      }
      const cum = new Float64Array(fx.length)
      for (let i = 1; i < fx.length; i++) cum[i] = cum[i - 1]! + Math.hypot(fx[i]! - fx[i - 1]!, fy[i]! - fy[i - 1]!)
      total = cum[cum.length - 1] ?? 0

      const n = Math.max(2, Math.ceil(total / STEP) + 1)
      xs = new Float32Array(n)
      ys = new Float32Array(n)
      reach = new Float32Array(n)
      let max = -Infinity
      let seg = 0
      for (let i = 0; i < n; i++) {
        const at = Math.min(total, i * STEP)
        while (seg < cum.length - 2 && cum[seg + 1]! < at) seg++
        const span = (cum[seg + 1] ?? cum[seg]!) - cum[seg]!
        const k = span > 0 ? (at - cum[seg]!) / span : 0
        const x = fx[seg]! + ((fx[seg + 1] ?? fx[seg]!) - fx[seg]!) * k
        const y = fy[seg]! + ((fy[seg + 1] ?? fy[seg]!) - fy[seg]!) * k
        xs[i] = x
        ys[i] = y
        max = Math.max(max, y)
        reach[i] = max
      }
      marks = mids.map(lengthAtY)
      // the charger, in the same road lengths the scroll line is matched in
      parkAt = lengthAtY(parkY)

      // The trail, in short pieces over the road up to the charger and on from
      // where the car leaves it (none over the unseen straight it parks on).
      // Each piece's glow gets its own blur region in px: a share of a piece's
      // own box (the old -10%/120%) is nothing on a straight vertical piece,
      // which has no width, and would cut its glow off.
      glowBox.replaceChildren()
      lineBox.replaceChildren()
      glowDefs.replaceChildren()
      trail = []
      const GLOW_PAD = 24 // blur (stdDeviation 5) x 3, plus half the 12px stroke
      const addTrail = (from: number, to: number) => {
        for (let a = from; a < to - 0.5; a += TRAIL_PIECE) {
          const b = Math.min(to, a + TRAIL_PIECE)
          const i0 = Math.max(0, Math.floor(a / STEP))
          const i1 = Math.min(xs.length - 1, Math.ceil(b / STEP))
          let pd = `M${f(xs[i0]!)} ${f(ys[i0]!)}`
          let x0 = xs[i0]!
          let x1 = x0
          let y0 = ys[i0]!
          let y1 = y0
          for (let i = i0 + 1; i <= i1; i++) {
            pd += ` L${f(xs[i]!)} ${f(ys[i]!)}`
            x0 = Math.min(x0, xs[i]!)
            x1 = Math.max(x1, xs[i]!)
            y0 = Math.min(y0, ys[i]!)
            y1 = Math.max(y1, ys[i]!)
          }
          const id = `aj-glow-${trail.length}`
          const filter = document.createElementNS(SVG_NS, 'filter')
          filter.setAttribute('id', id)
          filter.setAttribute('filterUnits', 'userSpaceOnUse')
          filter.setAttribute('x', f(x0 - GLOW_PAD))
          filter.setAttribute('y', f(y0 - GLOW_PAD))
          filter.setAttribute('width', f(x1 - x0 + 2 * GLOW_PAD))
          filter.setAttribute('height', f(y1 - y0 + 2 * GLOW_PAD))
          const blur = document.createElementNS(SVG_NS, 'feGaussianBlur')
          blur.setAttribute('stdDeviation', '5')
          filter.appendChild(blur)
          glowDefs.appendChild(filter)

          const glow = document.createElementNS(SVG_NS, 'path')
          glow.setAttribute('class', s.trailGlow!)
          glow.setAttribute('filter', `url(#${id})`)
          const line = document.createElementNS(SVG_NS, 'path')
          line.setAttribute('class', s.trail!)
          const els = [glow, line]
          els.forEach((el) => el.setAttribute('d', pd))
          glowBox.append(glow)
          lineBox.append(line)
          const len = line.getTotalLength()
          // The gap is longer than the piece, so a hidden piece leaves no round
          // cap behind at its far end.
          els.forEach((el) => {
            el.style.strokeDasharray = `${len} ${len + 10}`
            el.style.strokeDashoffset = String(len)
          })
          trail.push({ from: a, to: b, len, els, shown: 0 })
        }
      }
      addTrail(0, parkAt)
      addTrail(parkAt + dwell, total)

      // The car's track, from the road's start to its end. Its sticky pin sits
      // on the scroll line in between (where the road is, by construction, at
      // that line), and rests at the ends before and after, as the car did.
      track.style.top = `${f(ys[0] ?? 0)}px`
      track.style.height = `${f(Math.max(0, exitY - (ys[0] ?? 0)))}px`

      // the scene's charger and cable, placed against the parked car
      stage.style.setProperty('--cx', `${cx}px`)
      const port: [number, number] = [cx + 14.6 * scale, cy - 20 * scale] // rear right, with the car nose-down
      const postX = cx + (wide ? 46 : 32)
      const plug = `M${f(port[0])} ${f(port[1])} C${f(port[0] + 6)} ${f(cy + 46)} ${f(postX - 18)} ${f(cy + 50)} ${f(postX)} ${f(cy + 14)}`
      cable.forEach((c) => c.setAttribute('d', plug))
    }

    let cur = 0
    let angle = 90
    let lit = -1
    let state: State | '' = ''
    let pct = -1
    let frame = 0

    const paint = () => {
      // Only across: the sticky pin already holds the car on the scroll line,
      // which is where the road is at `cur` (and at the track's ends outside it).
      const [x] = pointAt(cur)
      const [ax, ay] = pointAt(Math.max(0, cur - 8))
      const [bx, by] = pointAt(Math.min(total, cur + 8))
      let turning = false
      if (Math.hypot(bx - ax, by - ay) > 0.5) {
        const want = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI
        // turn the short way round, and ease it, so the bends read as steering
        const diff = ((want - angle + 540) % 360) - 180
        angle += diff * 0.22
        turning = Math.abs(diff) > 0.4
      }
      car.style.transform = `translate3d(${x.toFixed(2)}px,0,0) rotate(${angle.toFixed(2)}deg) scale(${scale})`
      // the bay rides with the car while it is parked, so it is never left on bare ground
      const parked = cur > parkAt - 2 && cur < parkAt + dwell + 2
      bay.style.transform = `translate3d(${x.toFixed(2)}px,0,0) scale(${(scale / 1.15).toFixed(3)})`
      bay.toggleAttribute('data-show', parked)

      // The trail up to the car. Only a piece whose drawn length changed is
      // touched, which in a frame is the one the car is on (two at a seam).
      for (const piece of trail) {
        const part = cur <= piece.from ? 0 : cur >= piece.to ? 1 : (cur - piece.from) / (piece.to - piece.from)
        const shown = Math.round(part * piece.len * 10) / 10
        if (shown !== piece.shown) {
          piece.shown = shown
          const offset = String(piece.len - shown)
          piece.els.forEach((el) => (el.style.strokeDashoffset = offset))
        }
      }

      // light every screen the car has reached
      let on = -1
      for (let i = 0; i < marks.length; i++) if (cur >= marks[i]! - 1) on = i
      if (on !== lit) {
        lit = on
        chapters.forEach((ch, i) => ch.toggleAttribute('data-on', i <= on))
      }

      // the charge
      const charge = Math.max(0, Math.min(1, (cur - parkAt) / dwell))
      const next: State = cur < parkAt - 1 ? 'arriving' : cur < parkAt + dwell - 1 ? (charge > 0.995 ? 'charged' : 'charging') : 'leaving'
      if (next !== state) {
        state = next
        stage.dataset.state = next
        car.classList.toggle(s.charging!, next === 'charging')
      }
      const p = Math.round(FROM + (TO - FROM) * charge)
      if (p !== pct) {
        pct = p
        const added = (p - FROM) / 100
        pctEls.forEach((el) => (el.textContent = String(p)))
        kwhEl.textContent = (BATTERY_KWH * added).toFixed(1)
        kmEl.textContent = String(Math.round(RANGE_KM * added))
        barEl.style.transform = `scaleX(${p / 100})`
      }
      // only when it changes: rewriting the same text every frame repainted the panel every frame
      const label =
        next === 'arriving' ? 'On the way' : next === 'leaving' ? 'Unplugged' : charge < 0.01 ? 'Plugged in' : next === 'charged' ? 'Charged' : 'Charging'
      if (statusEl.textContent !== label) statusEl.textContent = label
      return turning
    }

    const tick = () => {
      frame = 0
      if (!total) return
      cur = lengthAtY(lineY - svg.getBoundingClientRect().top)
      // keep painting until the car has finished turning
      if (paint()) frame = requestAnimationFrame(tick)
    }
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(tick)
    }

    const rebuild = () => {
      build()
      tick()
      svg.dataset.ready = ''
      track.dataset.ready = ''
    }

    rebuild()
    // Size changes arrive in bursts (images and fonts settling); rebuild once per frame.
    let queued = 0
    const onResize = () => {
      if (!queued)
        queued = requestAnimationFrame(() => {
          queued = 0
          rebuild()
        })
    }
    const sizes = new ResizeObserver(onResize)
    sizes.observe(root)
    desktop.addEventListener('change', onResize)
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', wake, { passive: true })
    document.fonts?.ready.then(() => rebuild()).catch(() => {})

    return () => {
      sizes.disconnect()
      desktop.removeEventListener('change', onResize)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', wake)
      if (frame) cancelAnimationFrame(frame)
      if (queued) cancelAnimationFrame(queued)
    }
  }, [])

  return (
    <section
      ref={rootRef}
      id="screens"
      data-theme="light"
      aria-labelledby="journey-title"
      className={cn(s.journey, 'scroll-mt-[var(--nav-h)]')}
    >
      {/* The road, behind everything. Built by the script from the layout. */}
      <svg ref={svgRef} aria-hidden="true" className={s.road} preserveAspectRatio="none">
        {/* one blur per trail piece, sized to it (built by the script) */}
        <defs data-glow-defs="" />
        <RoadPiece n={0} />
        <RoadPiece n={1} />
        {/* the trail, in pieces (built by the script; see TRAIL_PIECE): every
            glow under every line, so no piece's glow covers its neighbour's line */}
        <g data-trail-glows="" />
        <g data-trail-lines="" />
        <path data-full="" fill="none" stroke="none" />
      </svg>

      {/*
        The car, on its own track (see .carTrack): a sticky pin holds it on the
        scroll line, the script only steers it across the road.
      */}
      <div ref={trackRef} aria-hidden="true" className={s.carTrack}>
        <div className={s.carPin}>
          {/* the charging bay: a stretch of road that stays under the car while it charges */}
          <div data-bay="" className={s.bay}>
            <svg width="80" height="340" viewBox="-40 -170 80 340">
              <defs>
                <linearGradient id="aj-bayfade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#fff" stopOpacity="0" />
                  <stop offset=".3" stopColor="#fff" stopOpacity="1" />
                  <stop offset=".7" stopColor="#fff" stopOpacity="1" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
                <mask id="aj-baymask" maskContentUnits="userSpaceOnUse">
                  <rect x="-40" y="-170" width="80" height="340" fill="url(#aj-bayfade)" />
                </mask>
              </defs>
              <g mask="url(#aj-baymask)">
                <rect x="-17" y="-170" width="34" height="340" fill="rgba(11,12,14,.05)" />
                <line x1="0" y1="-170" x2="0" y2="170" className={s.roadLane} />
              </g>
              <rect x="-25" y="-44" width="50" height="88" rx="10" fill="rgba(255,255,255,.8)" stroke="rgba(63,82,0,.55)" strokeWidth="1.2" strokeDasharray="4 5" />
            </svg>
          </div>
          <div data-car="" className={s.car}>
            <svg width="120" height="120" viewBox="-60 -60 120 120">
              <CarGlyph />
            </svg>
          </div>
        </div>
      </div>

      <div ref={headRef} className={cn(WRAP, 'relative z-[2] grid justify-items-center text-center')} data-reveal="">
        <Eyebrow tone="light">The app at a glance</Eyebrow>
        <h2 id="journey-title" className={cn(H2_CLASS, 'text-ink')}>
          Four screens, <Hl>one journey</Hl>
        </h2>
        <p className={cn(LEAD_CLASS, 'mx-auto text-muted')}>
          Scroll down and follow the drive: find a charger, check it before you go, plan the trip around your range and keep it all
          in your account.
        </p>
      </div>

      <ol ref={listRef} className={cn(WRAP, s.chapters)}>
        {CHAPTERS.map((ch, i) => (
          <li key={ch.key} data-chapter="" className={cn(s.chapter, i % 2 === 1 && s.flip)}>
            <figure data-screen="" className={s.screen} data-reveal="">
              <Image src={ch.src} alt={ch.alt} width={1280} height={1600} sizes="(min-width: 1024px) 500px, 88vw" quality={90} priority={i === 0} />
            </figure>

            <div data-copy="" className={s.copy}>
              <p className="mb-5 flex items-center gap-3" data-reveal="">
                <span className={s.step}>{ch.step}</span>
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-muted">{ch.label}</span>
              </p>
              <h3 className="m-0 text-balance font-display text-[clamp(30px,3.1vw,48px)] leading-[1.04] text-ink" data-reveal="">
                {ch.title}
              </h3>
              <p className="mt-4 max-w-[34rem] text-pretty text-[clamp(15.5px,1.15vw,17.5px)] leading-[1.65] text-muted" data-reveal="">
                {ch.body}
              </p>
              <div className={s.proof} data-reveal="">
                {ch.proof}
              </div>
            </div>
          </li>
        ))}
      </ol>

      {/*
        The destination. The stage is a screen taller than its scene for every
        bit of charge; the scene sticks while the car charges, then lets go and
        the car drives on into the features below.
      */}
      <div ref={stageRef} data-state="arriving" className={s.stage}>
        <div className={s.scene}>
          <div className={s.sceneHead}>
            <Eyebrow tone="light" className="mb-3">
              Destination
            </Eyebrow>
            <h3 className="m-0 text-balance font-display text-[clamp(28px,3.4vw,52px)] leading-[1.04] text-ink">
              You&rsquo;ve arrived. <Hl>Time to charge.</Hl>
            </h3>
            <p className="mx-auto mt-3 max-w-[30rem] text-pretty text-[13.5px] leading-relaxed text-muted">
              Example charge: the BMW i4 from {FROM}% to {TO}% on a DC fast charger. Keep scrolling to charge it.
            </p>
          </div>

          <svg aria-hidden="true" className={s.cableSvg}>
            <path data-cable="" pathLength={1} className={s.cable} />
            <path data-cable="" pathLength={1} className={s.cableFlow} />
          </svg>

          <div className={s.post} aria-hidden="true">
            <AppIcon name="plug" />
            <b>
              <span data-pct="">{FROM}</span>%
            </b>
          </div>

          <div className={s.battery} role="group" aria-label="Example charge">
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-ink/45">BMW i4 · DC</p>
              <p data-status="" className={s.status}>
                On the way
              </p>
            </div>
            <p className={cn(MONO, s.pct)}>
              <span data-pct="">{FROM}</span>
              <small>%</small>
            </p>
            <div className={s.bar}>
              <span data-bar="" style={{ transform: `scaleX(${FROM / 100})` }} />
              <i style={{ left: `${TO}%` }} aria-hidden="true" />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-ink/[0.07] bg-[#FAF9F6] px-3 py-2.5">
                <p className={cn(MONO, 'text-[17px] font-semibold leading-none text-ink')}>
                  +<span data-kwh="">0.0</span>
                  <span className="ml-1 text-[11.5px] font-medium text-muted">kWh</span>
                </p>
                <p className="mt-1 text-[12px] text-muted">Energy added</p>
              </div>
              <div className="rounded-2xl border border-ink/[0.07] bg-[#FAF9F6] px-3 py-2.5">
                <p className={cn(MONO, 'text-[17px] font-semibold leading-none text-ink')}>
                  +<span data-km="">0</span>
                  <span className="ml-1 text-[11.5px] font-medium text-muted">km</span>
                </p>
                <p className="mt-1 text-[12px] text-muted">Range added</p>
              </div>
            </div>
          </div>

          <div className={s.next}>
            <p className={s.soon}>
              <i aria-hidden="true" />
              Coming soon to iOS and Android
            </p>
            <p className="mt-3 text-pretty text-[14.5px] leading-relaxed text-muted">
              Until the app is in the stores, the same charge map, route planner and car catalogue are here on the website.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link href="/map" className={cn(s.cta, s.ctaVolt)}>
                <AppIcon name="map" />
                Open the charge map
              </Link>
              <Link href="/routes" className={s.cta}>
                <AppIcon name="route" />
                Plan a route
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
