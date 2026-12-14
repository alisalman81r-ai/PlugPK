// src/components/route/RoutesPlanner.tsx
'use client'

import { Bookmark, BookmarkCheck, Check, Pencil, Route as RouteIcon, Share2, X } from '@/components/ui/icons'
import dynamic from 'next/dynamic'
import * as React from 'react'

import { GLASS_CARD, GLASS_EDGE, GLASS_GLOW, GLASS_SCROLL, GLASS_SHELL_LG } from '@/components/map/glass'
import { MAP_STAGE, PANEL_GUTTER, PANEL_WIDTH } from '@/components/map/layout'
import { MapLoadingMark } from '@/components/map/MapLoadingMark'
import { preloadMapStyle } from '@/components/map/map-style'
import { PopularRoutes } from '@/components/route/PopularRoutes'
import { RouteInputForm, VEHICLE_TRIGGER_ID } from '@/components/route/RouteInputForm'
import { RouteResultsView } from '@/components/route/RouteResultsView'
import { MorphIcon } from '@/components/ui'
import { Faq, Hl, SectionHead, WRAP } from '@/components/v2/ui'
import { useMyCar } from '@/hooks/useMyCar'
import { useRoutePlanner } from '@/hooks/useRoutePlanner'
import { sheetTransform, useSheet } from '@/hooks/useSheet'
import { formatDuration as formatChargeDuration } from '@/lib/charging-time'
import { saveMyRoute } from '@/lib/db/route-actions'
import { ROUTES_FAQS } from '@/lib/faqs'
import { gsap, prefersReduced } from '@/lib/gsap'
import type { PopularRoute } from '@/lib/route-distances'
import { vehicleName, type RouteVehicle } from '@/lib/route-plan'
import type { Station } from '@/lib/types'
import { cn, formatDuration } from '@/lib/utils'

/**
 * The route planner: the map is the page, and the planner is a black glass
 * panel over it.
 *
 *   - The map (RouteMap) fills the screen under the navbar, with every listed
 *     charger on it. It previews the two cities as they are typed and draws
 *     the plan once there is one.
 *   - Desktop: the panel runs down the left — the trip form at its head, then
 *     the popular routes, or the plan once made. The map's camera is padded by
 *     the panel's width so nothing is framed underneath it.
 *   - Phone: the same panel is a sheet at the bottom. It starts raised on the
 *     form; a plan lowers it so the route on the map can be seen, with the
 *     trip's headline still showing in its peek.
 *
 * It replaced an ink hero, a popular-routes sheet, a form card and a results
 * page with a drawn straight-line map beside the plan.
 */

// Both map SDKs need `window`; the map arrives as its own chunk.
// The style starts downloading now, alongside that chunk, not after it.
preloadMapStyle()
const RouteMap = dynamic(() => import('@/components/route/RouteMap').then((mod) => mod.RouteMap), {
  ssr: false,
  loading: () => <MapLoadingMark />,
})

/** How much of the lowered sheet shows: its grab zone and the trip's headline. */
const SHEET_PEEK = 150

export interface RoutesPlannerProps {
  /** The EVs the planner can route, read from the catalogue by the page. */
  vehicles: RouteVehicle[]
  /** Every listing the map shows — what the plan can stop at. */
  stations: Station[]
}

/** Signed in, signed out, or not known yet — the last is not the same as out. */
type Viewer = { name: string } | null | undefined

/** lg and up, live. False on the server and first paint: the classes carry the layout until then. */
function useIsDesktop() {
  const [desktop, setDesktop] = React.useState(false)
  React.useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)')
    const update = () => setDesktop(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return desktop
}

export function RoutesPlanner({ vehicles, stations }: RoutesPlannerProps) {
  const planner = useRoutePlanner(stations)
  const isDesktop = useIsDesktop()
  const sheet = useSheet(true)

  /*
    Signed in? Asked of /api/me, the endpoint the header also asks. Undefined
    until it answers, so neither "Save" nor "Sign in to save" flashes up wrong.
  */
  const [viewer, setViewer] = React.useState<Viewer>(undefined)
  React.useEffect(() => {
    const abort = new AbortController()
    fetch('/api/me', { signal: abort.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((data: { user?: { name: string } | null }) => setViewer(data.user ?? null))
      .catch(() => {
        if (!abort.signal.aborted) setViewer(null)
      })
    return () => abort.abort()
  }, [])
  const [saveError, setSaveError] = React.useState<string | null>(null)
  const [copied, setCopied] = React.useState<'done' | 'failed' | null>(null)
  /** This page with the plan in its query, for the sign-in link's way back. */
  const [returnTo, setReturnTo] = React.useState('/routes')

  /*
    A planned route lives in the address bar — ?from=&to=&car=&battery= — so
    Share copies a link that opens the same plan, a saved route on the
    dashboard can link straight back here, and signing in to save it comes
    back to the same plan. Opening such a link fills the form and plans it.
  */
  const [autoRun, setAutoRun] = React.useState(false)
  const { setOrigin, setDestination, setSelectedVehicle, setBatteryPercent } = planner
  /** The link named a car, which the driver's own car must not override. */
  const linkChoseCar = React.useRef(false)
  React.useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    linkChoseCar.current = q.has('car')
    const from = q.get('from')?.trim()
    const to = q.get('to')?.trim()
    const car = vehicles.find((v) => v.id === q.get('car'))
    // A car page links here with ?car= alone ("Plan a trip in this car"):
    // preselect it, and plan only when the journey is in the link too.
    if (car) setSelectedVehicle(car)
    if (!from || !to || !car) return
    setOrigin(from)
    setDestination(to)
    setSelectedVehicle(car)
    const battery = Number(q.get('battery'))
    if (q.has('battery') && Number.isFinite(battery) && battery >= 0 && battery <= 100) {
      setBatteryPercent(Math.round(battery))
    }
    setAutoRun(true)
  }, [vehicles, setOrigin, setDestination, setSelectedVehicle, setBatteryPercent])

  /*
    The driver's own car, from their garage, once the link has been read:
    only when the link named no car and none is picked yet.
  */
  const myCar = useMyCar()
  const appliedMyCar = React.useRef(false)
  const { selectedVehicle } = planner
  React.useEffect(() => {
    if (myCar === undefined || appliedMyCar.current) return
    appliedMyCar.current = true
    if (linkChoseCar.current || selectedVehicle || !myCar) return
    const mine = vehicles.find((v) => v.id === myCar.slug)
    if (mine) setSelectedVehicle(mine)
  }, [myCar, vehicles, selectedVehicle, setSelectedVehicle])

  const { canCalculate, calculateRoute } = planner
  React.useEffect(() => {
    if (!autoRun || !canCalculate) return
    setAutoRun(false)
    void calculateRoute()
  }, [autoRun, canCalculate, calculateRoute])

  const route = planner.plannedRoute
  const { setOpen: setSheetOpen } = sheet
  const scrollRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const url = new URL(window.location.href)
    for (const key of ['from', 'to', 'car', 'battery']) url.searchParams.delete(key)
    if (route) {
      url.searchParams.set('from', route.origin)
      url.searchParams.set('to', route.destination)
      url.searchParams.set('car', route.vehicle.id)
      // The charge the plan was made on, not wherever the slider is now.
      url.searchParams.set('battery', String(route.startPercent))
    }
    window.history.replaceState(null, '', url)
    setReturnTo(`${url.pathname}${url.search}`)
    setSaveError(null)
    // A new plan: the panel starts at its top, and on a phone the sheet
    // lowers so the route on the map shows.
    scrollRef.current?.scrollTo({ top: 0 })
    if (route) setSheetOpen(false)
  }, [route, setSheetOpen])

  /** Saved to the account at once; put back if the server refuses. */
  const handleSave = React.useCallback(async () => {
    if (!route || planner.isSaved) return
    planner.saveRoute()
    setSaveError(null)
    const result = await saveMyRoute({
      origin: route.origin,
      destination: route.destination,
      carId: route.vehicle.id,
      carName: vehicleName(route.vehicle),
      batteryPercent: route.startPercent,
      distanceKm: route.totalDistanceKm,
      durationMin: route.estimatedDriveTimeMinutes + route.totalChargingTimeMinutes,
      stops: route.plan.stops.length,
    }).catch(() => null)
    if (!result?.ok) {
      planner.unsaveRoute()
      setSaveError(result?.message ?? 'Could not save this route. Try again.')
    }
  }, [planner, route])

  /** The copy button's label for 2.4s after a press, as page-routes.js does. */
  const copiedTimer = React.useRef<number>()
  React.useEffect(() => () => window.clearTimeout(copiedTimer.current), [])
  const handleShare = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied('done')
    } catch {
      // Clipboard permission denied: point at the address bar instead.
      setCopied('failed')
    }
    window.clearTimeout(copiedTimer.current)
    copiedTimer.current = window.setTimeout(() => setCopied(null), 2400)
  }, [])

  /**
   * A tapped popular route fills the form in. With a car already picked it
   * plans at once; without one, the EV picker takes focus and flashes a volt
   * ring so the next step is obvious.
   */
  const popularTimer = React.useRef<number>()
  React.useEffect(() => () => window.clearTimeout(popularTimer.current), [])
  const applyPopularRoute = React.useCallback(
    (picked: PopularRoute) => {
      setOrigin(picked.from)
      setDestination(picked.to)
      window.clearTimeout(popularTimer.current)
      if (selectedVehicle) {
        setAutoRun(true)
        return
      }
      const reduce = prefersReduced()
      popularTimer.current = window.setTimeout(
        () => {
          const trigger = document.getElementById(VEHICLE_TRIGGER_ID)
          if (!trigger) return
          trigger.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' })
          trigger.focus({ preventScroll: true })
          if (!reduce) {
            gsap.fromTo(
              trigger,
              { boxShadow: '0 0 0 0 rgba(212,255,58,0)' },
              {
                boxShadow: '0 0 0 6px rgba(212,255,58,.7)',
                duration: 0.35,
                yoyo: true,
                repeat: 3,
                ease: 'power2.inOut',
                clearProps: 'boxShadow',
                // A yoyo ends on its start value, where GSAP skips clearProps.
                onComplete: () => void gsap.set(trigger, { clearProps: 'boxShadow' }),
              },
            )
          }
        },
        reduce ? 0 : 250,
      )
    },
    [setOrigin, setDestination, selectedVehicle],
  )

  /** A stop's name in the plan: fly the map to it (and lower the sheet on a phone). */
  const [focus, setFocus] = React.useState<{ order: number; n: number } | null>(null)
  const focusStop = React.useCallback(
    (order: number) => {
      setFocus((prev) => ({ order, n: (prev?.n ?? 0) + 1 }))
      setSheetOpen(false)
    },
    [setSheetOpen],
  )

  /** A nearby charger picked in the plan: fly the map to it (and lower the sheet on a phone). */
  const [flyTo, setFlyTo] = React.useState<{ lat: number; lng: number; n: number } | null>(null)
  const focusPlace = React.useCallback(
    (at: { lat: number; lng: number }) => {
      setFlyTo((prev) => ({ ...at, n: (prev?.n ?? 0) + 1 }))
      setSheetOpen(false)
    },
    [setSheetOpen],
  )

  /** The form still describes the plan on screen. */
  const isPlanned =
    route !== null &&
    route.origin === planner.origin.trim() &&
    route.destination === planner.destination.trim() &&
    route.vehicle.id === planner.selectedVehicle?.id &&
    route.startPercent === planner.batteryPercent

  /** The form, folded while a plan is on screen until "Edit trip" opens it. */
  const [editing, setEditing] = React.useState(false)
  React.useEffect(() => {
    setEditing(false)
  }, [route])

  const unreachable = route?.plan.status === 'unreachable'
  const total = route
    ? unreachable
      ? 'not possible on listed chargers'
      : `~${formatDuration(Math.round(route.estimatedDriveTimeMinutes + route.totalChargingTimeMinutes))}`
    : null

  /*
    Saving is an account feature. Signed out, it is a link to sign in that
    brings the visitor back to this same plan (it lives in the query string).
  */
  const ACTION = 'inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt [&_svg]:h-4 [&_svg]:w-4'
  const saveControl = viewer ? (
    <button
      type="button"
      onClick={() => void handleSave()}
      aria-pressed={planner.isSaved}
      className={cn(ACTION, planner.isSaved ? 'border border-volt/50 bg-volt/[0.12] text-volt' : 'bg-volt text-ink hover:bg-[#E0FF6B]')}
    >
      <MorphIcon active={planner.isSaved} on={BookmarkCheck} off={Bookmark} size={16} />
      {planner.isSaved ? 'Saved' : 'Save route'}
    </button>
  ) : viewer === null ? (
    <a href={`/login?redirect=${encodeURIComponent(returnTo)}`} className={cn(ACTION, 'bg-volt text-ink hover:bg-[#E0FF6B]')}>
      <Bookmark aria-hidden="true" />
      Sign in to save
    </a>
  ) : null

  return (
    <>
      <section
        data-theme="light"
        aria-label="Route planner"
        style={
          {
            '--panel-w': `${PANEL_WIDTH}px`,
            '--sheet-y': sheetTransform(sheet, SHEET_PEEK),
          } as React.CSSProperties
        }
        className={cn('relative isolate overflow-hidden bg-[#ECEAE3]', MAP_STAGE)}
      >
        <h1 className="sr-only">EV route planner for Pakistan</h1>
        <link rel="preconnect" href="https://tiles.openfreemap.org" crossOrigin="anonymous" />

        {/* ── The map ── */}
        <div className="absolute inset-0">
          <RouteMap
            trip={route}
            origin={planner.origin}
            destination={planner.destination}
            stations={stations}
            padLeft={isDesktop ? PANEL_WIDTH + PANEL_GUTTER : 0}
            padBottom={isDesktop ? 0 : SHEET_PEEK}
            focus={focus}
            flyTo={flyTo}
            onAddStop={planner.addStop}
            onRemoveStop={planner.removeStop}
          />
        </div>

        {/* ── The planner: a panel down the left from lg, a sheet below it ── */}
        <section
          aria-label="Plan your route"
          className={cn(
            'absolute isolate z-20 flex min-h-0 flex-col overflow-hidden text-white',
            GLASS_SHELL_LG,
            'max-lg:inset-x-0 max-lg:bottom-0 max-lg:top-3 max-lg:rounded-t-[28px] max-lg:shadow-[0_-12px_40px_-12px_rgba(11,12,14,.5)] max-lg:[transform:var(--sheet-y)]',
            sheet.drag === null && 'max-lg:[transition:transform_.45s_cubic-bezier(.16,1,.3,1)]',
            // GLASS_FRAME, from lg only (written out: Tailwind needs literal classes).
            'lg:bottom-4 lg:left-4 lg:top-4 lg:w-[var(--panel-w)] lg:rounded-[28px] lg:border lg:border-black/40 lg:shadow-[0_30px_80px_-20px_rgba(11,12,14,.7)]',
          )}
        >
          <div aria-hidden="true" className={GLASS_GLOW} />

          {/* The head: grab zone on a phone, the trip's headline everywhere. */}
          <div {...sheet.grabProps} className="relative shrink-0 select-none px-5 pb-4 pt-2.5 max-lg:cursor-grab max-lg:touch-none lg:pt-4">
            <span aria-hidden="true" className="mx-auto mb-2.5 block h-1 w-10 rounded-full bg-white/20 lg:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-volt">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-volt shadow-[0_0_10px_rgba(212,255,58,.9)]" />
                  Route planner
                  <span className="ml-1 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 tracking-[0.12em] text-white/55">
                    {stations.length} chargers
                  </span>
                </p>
                <h2 aria-live="polite" className="mt-1.5 truncate font-display text-[24px] leading-[1.1]">
                  {route ? (
                    <>
                      {route.origin} <span className="text-white/35">→</span> {route.destination}
                    </>
                  ) : (
                    'Plan an EV trip'
                  )}
                </h2>
                <p className="mt-1 truncate font-mono text-[12px] text-white/50">
                  {route ? (
                    <>
                      {route.totalDistanceKm.toLocaleString('en-PK')} km · <span className={unreachable ? 'text-[#FF8A5C]' : 'text-volt'}>{total}</span> ·{' '}
                      {route.plan.stops.length} stop{route.plan.stops.length === 1 ? '' : 's'}
                      {route.totalChargingTimeMinutes > 0 ? ` · ~${formatChargeDuration(route.totalChargingTimeMinutes)} charging` : ''}
                    </>
                  ) : (
                    'Two cities and your car. We place the stops.'
                  )}
                </p>
              </div>
              {route ? (
                <button
                  type="button"
                  onClick={() => {
                    planner.resetRoute()
                    setSheetOpen(true)
                  }}
                  aria-label="Clear this plan"
                  title="New trip"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 bg-white/[0.06] text-white/75 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              ) : (
                <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-volt/15 text-volt">
                  <RouteIcon className="h-[18px] w-[18px]" />
                </span>
              )}
            </div>
          </div>

          <div ref={scrollRef} data-lenis-prevent="" className={cn('relative grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-5 px-4 pb-5', GLASS_SCROLL)}>
            {route && !editing ? (
              /* With a plan on screen the form folds to one line, so the plan
                 gets the panel; "Edit trip" opens it again. */
              <div className={cn(GLASS_CARD, 'flex items-center gap-3 p-3.5')}>
                <span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-volt/15 text-volt">
                  <RouteIcon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14.5px] font-semibold text-white">
                    {route.origin} <span className="text-white/35">→</span> {route.destination}
                  </p>
                  <p className="truncate font-mono text-[11.5px] text-white/50">
                    {vehicleName(route.vehicle)} · leaving on {route.startPercent}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  aria-expanded={false}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/15 px-3.5 text-[13px] font-semibold text-white transition-colors hover:border-volt hover:text-volt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
                >
                  <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                  Edit trip
                </button>
              </div>
            ) : (
            <div className={cn(GLASS_CARD, 'p-4')}>
              <RouteInputForm
                origin={planner.origin}
                destination={planner.destination}
                vehicles={vehicles}
                selectedVehicle={planner.selectedVehicle}
                batteryPercent={planner.batteryPercent}
                isCalculating={planner.isCalculating}
                canCalculate={planner.canCalculate}
                isPlanned={isPlanned}
                onOriginChange={planner.setOrigin}
                onDestinationChange={planner.setDestination}
                onVehicleSelect={planner.setSelectedVehicle}
                onBatteryChange={planner.setBatteryPercent}
                onSwapLocations={planner.swapLocations}
                onCalculate={planner.calculateRoute}
              />
            </div>
            )}

            {planner.error ? (
              <p role="alert" className="rounded-[18px] border border-[#FF5A1F]/40 bg-[#FF5A1F]/10 px-4 py-3 text-center text-[13.5px] font-medium text-[#FF8A5C]">
                {planner.error}
              </p>
            ) : null}

            {route ? (
              <RouteResultsView
                trip={route}
                onFocusStop={focusStop}
                onFocusPlace={focusPlace}
                onChooseCharge={planner.chooseCharge}
                onReplanFrom={planner.replanFrom}
                actions={
                  <>
                    {saveControl}
                    <button type="button" onClick={handleShare} className={cn(ACTION, 'border border-white/15 text-white hover:border-white/40')}>
                      {copied === 'done' ? <Check aria-hidden="true" /> : <Share2 aria-hidden="true" />}
                      {copied === 'done' ? 'Link copied' : copied === 'failed' ? 'Copy the address bar' : 'Share'}
                    </button>
                  </>
                }
              />
            ) : (
              <PopularRoutes onSelect={applyPopularRoute} origin={planner.origin} destination={planner.destination} />
            )}

            {saveError ? (
              <p role="alert" className="rounded-[18px] border border-[#FF5A1F]/40 bg-[#FF5A1F]/10 px-4 py-3 text-center text-[13.5px] font-medium text-[#FF8A5C]">
                {saveError}
              </p>
            ) : null}
          </div>

          <span aria-hidden="true" className={cn(GLASS_EDGE, 'max-lg:hidden')} />
        </section>
      </section>

      <section data-theme="light" aria-labelledby="routes-faq-heading" className="bg-paper py-[clamp(80px,9vw,128px)]">
        <div className={WRAP}>
          <SectionHead
            eyebrow="FAQ"
            title={
              <span id="routes-faq-heading">
                Common questions about <Hl>planning</Hl>
              </span>
            }
          />
          <Faq items={ROUTES_FAQS.map((item) => ({ q: item.question, a: item.answer }))} />
        </div>
      </section>
    </>
  )
}
