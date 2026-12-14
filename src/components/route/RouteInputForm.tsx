// src/components/route/RouteInputForm.tsx
'use client'

import { AlertTriangle, ArrowLeft, ArrowUpDown, BatteryCharging, Car, LocateFixed, MapPin, MapPinned, Route, X } from '@/components/ui/icons'
import dynamic from 'next/dynamic'
import * as React from 'react'
import { createPortal } from 'react-dom'

import { GLASS_FIELD, GLASS_LABEL, GLASS_MENU } from '@/components/map/glass'
import { getLenis } from '@/components/motion/MotionProvider'
import { MyCarHint } from '@/components/tools/MyCarHint'
import { useListKeyboard } from '@/hooks/useListKeyboard'
import { useMyCar } from '@/hooks/useMyCar'
import { PAKISTAN_CITIES } from '@/lib/constants'
import { lookupPlace, nameForPosition, rememberPlace, searchPlaces, type Place } from '@/lib/places'
import { gsap, prefersReduced } from '@/lib/gsap'
import type { RouteVehicle } from '@/lib/route-plan'
import { cn } from '@/lib/utils'
import { BatterySlider } from './BatterySlider'
import { currentPosition, locateMessage } from './locate'
import { VehicleSelector } from './VehicleSelector'

export interface RouteInputFormProps {
  /** What the EV picker offers. */
  vehicles: RouteVehicle[]
  origin: string
  destination: string
  selectedVehicle: RouteVehicle | null
  batteryPercent: number
  isCalculating: boolean
  canCalculate: boolean
  /** A plan is on screen and the form still describes it: the button offers to plan again. */
  isPlanned?: boolean
  onOriginChange: (value: string) => void
  onDestinationChange: (value: string) => void
  onVehicleSelect: (value: RouteVehicle | null) => void
  onBatteryChange: (value: number) => void
  onSwapLocations: () => void
  onCalculate: () => void
}

/** The mono field label, with an icon. */
const LBL = cn('flex items-center gap-2 [&_svg]:h-3.5 [&_svg]:w-3.5', GLASS_LABEL)

const DOT_A = 'bg-[#35D07F] shadow-[0_0_0_3px_rgba(53,208,127,.22)]'
const DOT_B = 'bg-ember shadow-[0_0_0_3px_rgba(255,90,31,.22)]'

/** The EV picker's trigger: a tapped popular route focuses and flashes it. */
export const VEHICLE_TRIGGER_ID = 'route-ev'

/** The map for pinning a spot: loaded only when someone opens it. */
const PinPickerDialog = dynamic(() => import('./PinPickerDialog'), { ssr: false })

/** Ways to fill a field without typing, offered at the top of its list. */
type FieldAction = 'current' | 'pin'

interface CityFieldProps {
  id: string
  label: string
  dotClass: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  actions?: FieldAction[]
  /** The other field's value: where the pin map opens when this one has no spot yet. */
  otherValue?: string
}

function CityField({ id, label, dotClass, placeholder, value, onChange, actions = [], otherValue = '' }: CityFieldProps) {
  const [isFocused, setIsFocused] = React.useState(false)
  const wrapperRef = React.useRef<HTMLDivElement>(null)
  // The phone search sheet (rendered in a portal, so outside wrapperRef).
  const sheetRefOuter = React.useRef<HTMLDivElement>(null)
  const [locating, setLocating] = React.useState(false)
  const [actionError, setActionError] = React.useState<string | null>(null)
  const [pinOpen, setPinOpen] = React.useState(false)

  const fillCurrentLocation = async () => {
    setIsFocused(false)
    setActionError(null)
    setLocating(true)
    try {
      const at = await currentPosition()
      onChange(await nameForPosition(at.lat, at.lng, 'Current location'))
    } catch (failure) {
      setActionError(locateMessage(failure))
    } finally {
      setLocating(false)
    }
  }

  React.useEffect(() => {
    if (!isFocused) return

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (wrapperRef.current && !wrapperRef.current.contains(target) && !sheetRefOuter.current?.contains(target)) {
        setIsFocused(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    return () => document.removeEventListener('mousedown', handlePointerDown)
  }, [isFocused])

  /*
    Suggestions from two places: the main cities the site knows (instant),
    then every town and village OpenStreetMap knows in Pakistan, asked 250ms
    after the last keystroke so a burst of typing is one request.
  */
  const [remote, setRemote] = React.useState<{ query: string; places: Place[] }>({ query: '', places: [] })
  const [searching, setSearching] = React.useState(false)
  const query = value.trim()
  React.useEffect(() => {
    if (!isFocused || query.length < 2 || PAKISTAN_CITIES.some((city) => city.toLowerCase() === query.toLowerCase())) {
      setSearching(false)
      return
    }
    const abort = new AbortController()
    setSearching(true)
    const timer = window.setTimeout(() => {
      void searchPlaces(query, abort.signal).then((places) => {
        if (abort.signal.aborted) return
        setRemote({ query, places })
        setSearching(false)
      })
    }, 250)
    return () => {
      window.clearTimeout(timer)
      abort.abort()
    }
  }, [query, isFocused])

  const suggestions = React.useMemo<Place[]>(() => {
    const q = query.toLowerCase()
    if (q.length < 2) return []
    const local: Place[] = PAKISTAN_CITIES.filter((city) => city.toLowerCase().includes(q))
      .slice(0, 4)
      .flatMap((city) => {
        const at = lookupPlace(city)
        return at ? [{ name: city, detail: 'City', ...at }] : []
      })
    const seen = new Set(local.map((place) => place.name.toLowerCase()))
    const found = (remote.query.toLowerCase() === q ? remote.places : []).filter((place) => !seen.has(place.name.toLowerCase()))
    return [...local, ...found].slice(0, 7)
  }, [query, remote])

  const isKnown = lookupPlace(value) !== null
  const showSuggestions = isFocused && suggestions.length > 0 && !(isKnown && suggestions.some((place) => place.name === value))

  /*
    On a phone (below lg, where the planner is a bottom sheet) the field opens
    a full-screen search instead of a dropdown, the way maps apps do: a list
    hanging under a field near the bottom of the screen runs under the tab bar
    and the keyboard, and most of it cannot be seen. The search sits in the
    part of the screen the keyboard leaves (visualViewport), with the results
    first and the current-location and pin options under them once typing.
  */
  const compact = useCompact()
  const [sheet, setSheet] = React.useState(false)
  const sheetRef = sheetRefOuter
  const openSheet = () => {
    setIsFocused(true)
    setSheet(true)
  }
  const closeSheet = () => {
    setSheet(false)
    setIsFocused(false)
  }

  // The menu: the no-typing options on top (as soon as the field is focused), then the matches.
  const menuOpen = !compact && isFocused && !locating && (actions.length > 0 || showSuggestions)

  // The list drops in each time it opens (page-routes.js combo open():
  // y -6 → 0 and fades up, .35s expo.out) — on opening only, not as it filters.
  const listRef = React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(() => {
    if (!menuOpen || !listRef.current || prefersReduced()) return
    const tween = gsap.fromTo(listRef.current, { y: -6, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: 'expo.out' })
    return () => void tween.kill()
  }, [menuOpen])

  const pick = (place: Place) => {
    rememberPlace(place)
    onChange(place.name)
    setIsFocused(false)
    setSheet(false)
  }

  // ↓/↑ move through the suggestions, Enter picks, Escape closes.
  const keys = useListKeyboard({
    count: suggestions.length,
    open: showSuggestions,
    onPick: (index) => {
      const place = suggestions[index]
      if (place) pick(place)
    },
    onClose: () => {
      setIsFocused(false)
      setSheet(false)
    },
    onOpen: () => setIsFocused(true),
    resetKey: value,
  })

  /** The typed part of a suggestion, marked in volt. */
  const marked = (city: string) => {
    const q = value.trim()
    const at = city.toLowerCase().indexOf(q.toLowerCase())
    if (!q || at < 0) return city
    return (
      <>
        {city.slice(0, at)}
        <mark className="rounded-[4px] bg-volt/25 px-0.5 font-semibold text-volt">{city.slice(at, at + q.length)}</mark>
        {city.slice(at + q.length)}
      </>
    )
  }

  const openPin = () => {
    setIsFocused(false)
    setSheet(false)
    setActionError(null)
    setPinOpen(true)
  }

  const ROW = 'flex w-full items-center gap-3 rounded-xl px-3 text-left text-white hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none'

  /** Current location and pin: full rows, or (under results on a phone) a compact pair. */
  const actionRows = (small: boolean) =>
    actions.length > 0 ? (
      <div className={cn(small ? 'grid grid-cols-2 gap-2' : 'grid gap-0.5')}>
        {actions.includes('current') ? (
          <button
            type="button"
            // mousedown, not click: keeps focus in the input so the menu stays put.
            onMouseDown={(event) => event.preventDefault()}
            onClick={fillCurrentLocation}
            className={small ? cn(ROW, 'min-h-[44px] border border-white/10 bg-white/[0.04] text-[13.5px] font-medium') : cn(ROW, 'min-h-[52px] py-1.5')}
          >
            <LocateFixed size={16} className="shrink-0 text-volt" aria-hidden="true" />
            {small ? (
              'My location'
            ) : (
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">Use my current location</span>
                <span className="block text-[12px] text-white/45">Start from exactly where you are</span>
              </span>
            )}
          </button>
        ) : null}
        {actions.includes('pin') ? (
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={openPin}
            className={small ? cn(ROW, 'min-h-[44px] border border-white/10 bg-white/[0.04] text-[13.5px] font-medium') : cn(ROW, 'min-h-[52px] py-1.5')}
          >
            <MapPinned size={16} className="shrink-0 text-volt" aria-hidden="true" />
            {small ? (
              'Pin on map'
            ) : (
              <span className="min-w-0">
                <span className="block text-[15px] font-medium">Pin the location on a map</span>
                <span className="block text-[12px] text-white/45">Mark the exact spot, not just the city</span>
              </span>
            )}
          </button>
        ) : null}
      </div>
    ) : null

  const suggestionList = (big: boolean) =>
    showSuggestions ? (
      <div id={keys.listId} role="listbox" aria-label="Places">
        {suggestions.map((place, index) => (
          <button
            key={`${place.name}|${place.detail}`}
            type="button"
            role="option"
            tabIndex={-1}
            {...keys.optionProps(index)}
            aria-selected={keys.active === index}
            // mousedown, not click: keeps focus in the input so the list
            // does not close before the pick lands.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => pick(place)}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 text-left text-white hover:bg-white/[0.06] data-[active]:bg-white/[0.08]',
              big ? 'min-h-[56px] py-2' : 'min-h-[48px] py-1.5',
            )}
          >
            <MapPin size={16} className="shrink-0 text-white/35" aria-hidden="true" />
            <span className="min-w-0">
              <span className={cn('block truncate', big ? 'text-[16px]' : 'text-[15px]')}>{marked(place.name)}</span>
              {place.detail ? <span className="block truncate text-[12px] text-white/45">{place.detail}</span> : null}
            </span>
          </button>
        ))}
      </div>
    ) : null

  return (
    <div ref={wrapperRef} className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>

      <div className="relative">
        {/* The field's own marker: green for the start, ember for the end.
            The dashed rail in the form joins the two. */}
        <span
          aria-hidden="true"
          className={cn('pointer-events-none absolute left-[17px] top-1/2 z-[3] h-[10px] w-[10px] -translate-y-1/2 rounded-full', dotClass)}
        />

        <input
          id={id}
          type="text"
          value={value}
          // On a phone the field only opens the search; typing happens there.
          readOnly={compact}
          onClick={compact ? openSheet : undefined}
          onChange={(event) => {
            onChange(event.target.value)
            // Typing after Escape brings the suggestions back.
            setIsFocused(true)
          }}
          onFocus={() => (compact ? openSheet() : setIsFocused(true))}
          onKeyDown={compact ? undefined : keys.onKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={compact ? sheet : showSuggestions}
          aria-controls={keys.listId}
          aria-activedescendant={!compact && showSuggestions ? keys.activeId : undefined}
          className={cn(GLASS_FIELD, 'pl-11 pr-14 font-medium', isKnown && 'border-white/20', compact && 'cursor-pointer')}
        />

        {searching && !sheet ? (
          <span aria-hidden="true" className="pointer-events-none absolute right-[60px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-white/40 border-t-transparent" />
        ) : null}

        {locating ? (
          <span aria-hidden="true" className="pointer-events-none absolute right-[60px] top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-volt/70 border-t-transparent" />
        ) : null}

        {menuOpen ? (
          <div ref={listRef} className={cn('absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-[340px] overflow-y-auto', GLASS_MENU)}>
            {actions.length > 0 ? <div className={cn(showSuggestions && 'mb-1.5 border-b border-white/[0.08] pb-1.5')}>{actionRows(false)}</div> : null}
            {suggestionList(false)}
          </div>
        ) : null}
      </div>

      {compact && sheet ? (
        <SearchSheet
          sheetRef={sheetRef}
          label={label}
          dotClass={dotClass}
          placeholder={placeholder}
          value={value}
          onChange={(next) => {
            onChange(next)
            setIsFocused(true)
          }}
          onKeyDown={keys.onKeyDown}
          onClose={closeSheet}
          searching={searching}
        >
          {query.length < 2 ? (
            <>
              {actionRows(false)}
              <p className="mb-1 mt-4 px-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/40">Cities</p>
              <div className="flex flex-wrap gap-2 px-3">
                {QUICK_CITIES.map((city) => {
                  const at = lookupPlace(city)
                  return at ? (
                    <button
                      key={city}
                      type="button"
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pick({ name: city, detail: 'City', ...at })}
                      className="h-10 rounded-full border border-white/12 bg-white/[0.05] px-4 text-[14px] font-medium text-white hover:border-volt/50"
                    >
                      {city}
                    </button>
                  ) : null
                })}
              </div>
            </>
          ) : (
            <>
              {suggestionList(true)}
              {!showSuggestions && !searching ? (
                <p className="px-3 py-4 text-[14px] text-white/55">No places found for “{query}”. Try a nearby town, or pin it on the map.</p>
              ) : null}
              {actions.length > 0 ? <div className="mt-3 border-t border-white/[0.08] px-1 pt-3">{actionRows(true)}</div> : null}
            </>
          )}
        </SearchSheet>
      ) : null}

      {actionError ? (
        <p role="alert" className="mb-0 mt-1.5 pl-1 text-[12.5px] leading-snug text-[#FF9B7A]">
          {actionError}
        </p>
      ) : null}

      {actions.includes('pin') && pinOpen ? (
        <PinPickerDialog
          open={pinOpen}
          onClose={() => setPinOpen(false)}
          onPick={(name) => {
            setPinOpen(false)
            onChange(name)
          }}
          start={lookupPlace(value) ?? lookupPlace(otherValue)}
          title={label === 'From' ? 'Pin where you start' : 'Pin where you are going'}
        />
      ) : null}
    </div>
  )
}

/** The cities offered before anything is typed, on a phone. */
const QUICK_CITIES = ['Lahore', 'Islamabad', 'Karachi', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar']

/** Below lg the planner is a bottom sheet; there the fields open SearchSheet. */
function useCompact(): boolean {
  const [compact, setCompact] = React.useState(false)
  React.useEffect(() => {
    const query = window.matchMedia('(max-width: 1023px)')
    const update = () => setCompact(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  return compact
}

/**
 * The phone's full-screen place search: a header with back, the field and
 * clear, then the list. Sized to the visual viewport, so with the keyboard up
 * the list ends where the keyboard begins instead of running under it. The
 * page behind does not scroll while it is open.
 */
function SearchSheet({
  sheetRef,
  label,
  dotClass,
  placeholder,
  value,
  onChange,
  onKeyDown,
  onClose,
  searching,
  children,
}: {
  sheetRef: React.RefObject<HTMLDivElement>
  label: string
  dotClass: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void
  onClose: () => void
  searching: boolean
  children: React.ReactNode
}) {
  const [box, setBox] = React.useState<{ top: number; height: number } | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    const vv = window.visualViewport
    const update = () => setBox({ top: vv ? vv.offsetTop : 0, height: vv ? vv.height : window.innerHeight })
    update()
    vv?.addEventListener('resize', update)
    vv?.addEventListener('scroll', update)
    // The page under the search stays put.
    const lenis = getLenis()
    lenis?.stop()
    const html = document.documentElement
    const before = html.style.overflow
    html.style.overflow = 'hidden'
    // Focus on the next frame, once the sheet is on screen, so the keyboard opens.
    const raf = requestAnimationFrame(() => inputRef.current?.focus())
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      vv?.removeEventListener('resize', update)
      vv?.removeEventListener('scroll', update)
      lenis?.start()
      html.style.overflow = before
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
    }
    // onClose is a fresh closure each render; the listener only needs the latest at keydown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      ref={sheetRef}
      role="dialog"
      aria-modal="true"
      aria-label={label === 'From' ? 'Where are you starting from?' : 'Where are you going?'}
      className="fixed inset-x-0 z-[120] flex flex-col bg-[#0B0C0E] text-white"
      style={{ top: box?.top ?? 0, height: box?.height ?? '100dvh' }}
    >
      <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Back"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-white/80 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div className="relative min-w-0 flex-1">
          <span aria-hidden="true" className={cn('pointer-events-none absolute left-4 top-1/2 h-[10px] w-[10px] -translate-y-1/2 rounded-full', dotClass)} />
          <input
            ref={inputRef}
            type="search"
            enterKeyHint="search"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            autoComplete="off"
            spellCheck={false}
            aria-label={label}
            className={cn(GLASS_FIELD, 'pl-10 pr-11 text-[16px] font-medium [&::-webkit-search-cancel-button]:hidden')}
          />
          {searching ? (
            <span aria-hidden="true" className="pointer-events-none absolute right-12 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-white/40 border-t-transparent" />
          ) : null}
          {value ? (
            <button
              type="button"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange('')
                inputRef.current?.focus()
              }}
              aria-label="Clear"
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/60 hover:bg-white/[0.08] hover:text-white"
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      <div data-lenis-prevent="" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-[max(12px,env(safe-area-inset-bottom))] pt-2">
        {children}
      </div>
    </div>,
    document.body,
  )
}

/**
 * The trip, in the route planner's panel: two cities on a dashed rail with a
 * swap button between them, then the car, then the charge it leaves on, then
 * the one volt button.
 */
export function RouteInputForm({
  vehicles,
  origin,
  destination,
  selectedVehicle,
  batteryPercent,
  isCalculating,
  canCalculate,
  isPlanned = false,
  onOriginChange,
  onDestinationChange,
  onVehicleSelect,
  onBatteryChange,
  onSwapLocations,
  onCalculate,
}: RouteInputFormProps) {
  const myCar = useMyCar()
  const [attempted, setAttempted] = React.useState(false)
  const [swapSpin, setSwapSpin] = React.useState(false)

  const handleCalculate = () => {
    setAttempted(true)
    onCalculate()
  }

  const hints: string[] = []
  if (attempted && !origin.trim()) hints.push('Add a starting city')
  if (attempted && !destination.trim()) hints.push('Add a destination')
  if (attempted && !selectedVehicle) hints.push('Select your EV')

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        handleCalculate()
      }}
      className="grid gap-4"
    >
      <div className="relative grid gap-2">
        {/* The dashed rail from the From dot to the To dot: the fields are 48px
            tall, so the dots' centres sit 24px in from the pair's top and bottom. */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[30px] left-[21.5px] top-[30px] z-[2] border-l-[1.5px] border-dashed border-white/25"
        />

        <CityField
          id="route-origin"
          label="From"
          dotClass={DOT_A}
          placeholder="From: any city or town"
          value={origin}
          onChange={onOriginChange}
          actions={['current', 'pin']}
          otherValue={destination}
        />

        <button
          type="button"
          onClick={() => {
            setSwapSpin((spin) => !spin)
            onSwapLocations()
          }}
          aria-label="Swap origin and destination"
          className={cn(
            // The rotate property, so the half turn eases on its own spring.
            // Centred on the gap between the two fields, over their right ends.
            'absolute right-3 top-1/2 z-[4] -mt-5 grid h-10 w-10 place-items-center rounded-[12px] border border-white/15 bg-[#1A1C1F] text-white shadow-[0_8px_20px_-8px_rgba(0,0,0,.8)]',
            '[transition:background-color_.25s,border-color_.25s,color_.25s,rotate_.5s_cubic-bezier(.34,1.56,.64,1)] hover:border-volt hover:bg-volt hover:text-ink',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt',
            swapSpin && '[rotate:180deg]',
          )}
        >
          <ArrowUpDown size={18} aria-hidden="true" />
        </button>

        <CityField
          id="route-destination"
          label="To"
          dotClass={DOT_B}
          placeholder="To: any city or town"
          value={destination}
          onChange={onDestinationChange}
          actions={['pin']}
          otherValue={origin}
        />
      </div>

      <div className="grid gap-1.5">
        <span className={LBL}>
          <Car aria-hidden="true" />
          Your EV
        </span>
        <VehicleSelector triggerId={VEHICLE_TRIGGER_ID} vehicles={vehicles} selectedVehicle={selectedVehicle} onSelect={onVehicleSelect} />
        {myCar && vehicles.some((v) => v.id === myCar.slug) ? (
          <div className="mt-0.5">
            <MyCarHint
              tone="dark"
              car={myCar}
              selected={selectedVehicle?.id ?? ''}
              onUse={(slug) => onVehicleSelect(vehicles.find((v) => v.id === slug) ?? null)}
            />
          </div>
        ) : null}
      </div>

      <div className="grid gap-1.5">
        <span className={LBL}>
          <BatteryCharging aria-hidden="true" />
          Battery
        </span>
        <BatterySlider value={batteryPercent} onChange={onBatteryChange} vehicle={selectedVehicle} />
        {/* A low start, said before planning: the plan will say exactly where it bites. */}
        {batteryPercent < 30 ? (
          <p role="status" className="mt-1 flex gap-1.5 text-[12px] leading-[1.45] text-[#FF9B7A]">
            <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
            Low charge to start on: you may reach the first charger with very little left.
          </p>
        ) : null}
      </div>


      <button
        type="submit"
        disabled={isCalculating}
        aria-describedby={hints.length > 0 ? 'route-hints' : undefined}
        className={cn(
          'inline-flex h-[52px] w-full items-center justify-center gap-2.5 rounded-full text-[15px] font-semibold [transition:background-color_.2s,color_.2s,box-shadow_.3s,transform_.2s] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-volt focus-visible:ring-offset-2 focus-visible:ring-offset-ink [&_svg]:h-[18px] [&_svg]:w-[18px]',
          canCalculate || isCalculating
            ? 'bg-volt text-ink shadow-[0_12px_30px_-12px_rgba(212,255,58,.7)] hover:shadow-[0_16px_36px_-12px_rgba(212,255,58,.85)]'
            : 'bg-white/[0.08] text-white/45 hover:bg-white/[0.11]',
        )}
      >
        {isCalculating ? (
          <>
            <span aria-hidden="true" className="h-[18px] w-[18px] animate-spin rounded-full border-2 border-current border-t-transparent" />
            Planning your route…
          </>
        ) : (
          <>
            <Route aria-hidden="true" />
            {isPlanned ? 'Plan again' : 'Plan route'}
          </>
        )}
      </button>

      {hints.length > 0 ? (
        <p id="route-hints" aria-live="polite" className="-mt-1 text-center text-[13px] text-white/55">
          {hints.join(' · ')}
        </p>
      ) : null}
    </form>
  )
}
