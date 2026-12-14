// src/components/station/StationSidebar.tsx
'use client'

import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import {
  Bookmark,
  BookmarkCheck,
  CalendarCheck,
  Check,
  Clock,
  Copy,
  Flag,
  Globe,
  MapPin,
  Navigation2,
  Phone,
  Share2,
} from '@/components/ui/icons'
import Link from 'next/link'
import * as React from 'react'

import { AnimatedIcon, HoverButton, MorphIcon, RatingStars } from '@/components/ui'
import { useSavedStations } from '@/hooks/useSavedStations'
import { recordBusinessDirections } from '@/lib/db/business-actions'
import { SITE_CONFIG } from '@/lib/constants'
import { isSampleListing, publicWebsite } from '@/lib/sample-listings'
import { showsVerifiedBadge } from '@/lib/station-verification'
import type { DayHours, OperatingHours, Station } from '@/lib/types'
import { cn } from '@/lib/utils'

import { VerifiedBadge } from './VerifiedBadge'

export interface StationSidebarProps {
  station: Station
}

/** Where problems with a listing are reported — the address the legal pages use. */
const SUPPORT_EMAIL = SITE_CONFIG.email

function openDirections(station: Station) {
  // Counted before the tab opens, and deliberately not awaited: a driver asking
  // for directions should never wait on a metric. Business listings only —
  // stations entered by an operator have no owner to report to.
  if (station.businessId) {
    void recordBusinessDirections(station.businessId).catch(() => {})
  }

  window.open(
    `https://www.google.com/maps/dir/?api=1&destination=${station.coordinates.lat},${station.coordinates.lng}`,
    '_blank',
    'noopener,noreferrer',
  )
}

/**
 * Save, Share and Report — one implementation for the desktop sidebar and the
 * phone's bottom bar.
 *
 * ── Why the saved state is fetched here ──────────────────────────────
 *
 * The page used to read the session on the server to fill this in, which made
 * every station page dynamic: one cookie read, and nothing under /station could
 * be cached. The page is static now and this asks once, on the client, through
 * the same shared store every other Save button on the site uses.
 *
 * ── Why Save is shown to signed-out visitors ─────────────────────────
 *
 * It was hidden from them, so the one action a visitor came to find was not
 * there and nothing said why. Signed out, it is a link to sign in that comes
 * straight back to this station.
 */
function useStationActions(station: Station) {
  const { signedIn, isSaved, toggle } = useSavedStations()
  const [saveError, setSaveError] = React.useState<string | null>(null)
  const [shareState, setShareState] = React.useState<'idle' | 'copied' | 'failed'>('idle')
  const [pageUrl, setPageUrl] = React.useState(`/station/${station.slug}`)

  // The absolute URL is only known in the browser; the path stands in for the
  // first paint so the mailto body is never empty.
  React.useEffect(() => {
    setPageUrl(`${window.location.origin}${window.location.pathname}`)
  }, [])

  const saved = isSaved(station.id)
  const signInHref = `/login?redirect=${encodeURIComponent(`/station/${station.slug}`)}`

  const onSave = async () => {
    setSaveError(null)
    const ok = await toggle(station.id)
    if (!ok) setSaveError('Could not save this listing. Try again.')
  }

  const onShare = async () => {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: station.name, url })
        return
      } catch {
        // Dismissed, or the platform refused — fall through to copying.
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setShareState('copied')
    } catch {
      setShareState('failed')
    }
    window.setTimeout(() => setShareState('idle'), 2000)
  }

  const reportHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `Problem with ${station.name}`,
  )}&body=${encodeURIComponent(pageUrl)}`

  return { signedIn, saved, signInHref, onSave, saveError, onShare, shareState, reportHref }
}

const TILE =
  'group/act flex h-[52px] flex-col items-center justify-center gap-1 rounded-2xl border-[1.5px] border-ink/10 bg-white transition-[border-color,background-color] duration-200 hover:border-ink/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink'
const TILE_ICON = 'text-ink'
const TILE_LABEL = 'text-xs font-semibold text-muted group-hover/act:text-ink'

function ActionTiles({
  station,
  className,
  compact = false,
}: {
  station: Station
  className?: string
  /** Icon-only squares, for the phone bar where every pixel above the tab bar counts. */
  compact?: boolean
}) {
  const { signedIn, saved, signInHref, onSave, saveError, onShare, shareState, reportHref } =
    useStationActions(station)
  const tile = compact ? cn(TILE, 'h-11 w-11 shrink-0 rounded-full') : TILE
  const label = compact ? 'sr-only' : TILE_LABEL

  return (
    <>
      <div className={cn(compact ? 'flex gap-2' : 'grid grid-cols-3 gap-3', className)}>
        {signedIn === false ? (
          <Link href={signInHref} className={tile} aria-label={`Sign in to save ${station.name}`}>
            <Bookmark size={18} className={TILE_ICON} aria-hidden="true" />
            <span className={label}>Save</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => void onSave()}
            // Unknown for a moment while the session is read; not pressable
            // until then, so a tap cannot be lost.
            disabled={signedIn === null}
            aria-pressed={saved}
            className={cn(tile, saved && 'border-ink bg-ink hover:border-ink', 'disabled:opacity-60')}
          >
            <MorphIcon
              active={saved}
              on={BookmarkCheck}
              off={Bookmark}
              size={18}
              className={saved ? 'text-volt' : TILE_ICON}
            />
            <span className={cn(label, saved && 'text-white group-hover/act:text-white')}>
              {saved ? 'Saved' : 'Save'}
            </span>
          </button>
        )}

        <button type="button" onClick={() => void onShare()} className={tile}>
          <MorphIcon
            active={shareState === 'copied'}
            on={Check}
            off={Share2}
            size={18}
            className={shareState === 'copied' ? 'text-green-600' : TILE_ICON}
          />
          <span className={label} aria-live="polite">
            {shareState === 'copied' ? 'Link copied' : shareState === 'failed' ? 'Copy failed' : 'Share'}
          </span>
        </button>

        <a href={reportHref} className={tile}>
          <Flag size={18} className={TILE_ICON} aria-hidden="true" />
          <span className={label}>Report</span>
        </a>
      </div>

      {saveError ? (
        <p
          role="alert"
          className={cn(
            'text-center text-ui-sm text-red-600',
            // In the phone bar the row has no room below it, so the message
            // floats just above the bar instead.
            compact
              ? 'absolute inset-x-4 bottom-full mb-2 rounded-lg bg-white px-3 py-2 shadow-md'
              : 'mt-3',
          )}
        >
          {saveError}
        </p>
      ) : null}
    </>
  )
}

/**
 * Mobile sticky bar: the name, Navigate, and the same Save / Share / Report the
 * desktop sidebar carries. The sidebar is `hidden lg:block`, so before this row
 * existed a phone could navigate to a station and do nothing else with it.
 *
 * Lives here rather than in its own file because it shares this module's
 * navigate and action logic. Sits above the 64px BottomTabBar plus the device
 * safe area.
 */
export function StationMobileBar({ station }: StationSidebarProps) {
  return (
    <div data-theme="light" className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-ink/10 bg-paper/95 px-4 py-2.5 shadow-[0_-8px_24px_-12px_rgba(11,12,14,0.18)] backdrop-blur-md lg:hidden">
      {/* One row. It was two — the name and rating over the three tiles — and
          with the tab bar beneath, the pair covered a quarter of a 360px
          screen. The name is already the page's heading. */}
      <div className="flex items-center gap-2">
        <ActionTiles station={station} compact />

        {/* On every station. Where the station takes no bookings, #book says
            so and points to nearby chargers that do. */}
        {BOOKINGS_LIVE ? (
        <a
          href="#book"
          aria-label={`Book a slot at ${station.name}`}
          className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border-[1.5px] border-volt-edge bg-volt-tint px-3.5 text-sm font-semibold text-ink"
        >
          <CalendarCheck size={16} aria-hidden="true" />
          Book
        </a>
        ) : null}

        <button
          type="button"
          onClick={() => openDirections(station)}
          aria-label={`Navigate to ${station.name}`}
          className="flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white"
        >
          Navigate
          <Navigation2 size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

const DAY_KEYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const

type DayKey = (typeof DAY_KEYS)[number]

const DAY_LABEL: Record<DayKey, string> = {
  sunday: 'Sunday',
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
}

/** Monday-first display order, independent of the Date.getDay() indexing. */
const DISPLAY_ORDER: DayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

function formatDay(hours: DayHours | undefined): string {
  if (!hours) return '—'
  return hours.isClosed ? 'Closed' : `${hours.open} – ${hours.close}`
}

/**
 * Whether any hours were actually given.
 *
 * Business listings do not collect opening times, and arrive with every day
 * marked closed so the type holds (HOURS_UNKNOWN in business-to-station). Drawn
 * as a table, that read "Closed" seven days a week — a claim nobody made.
 */
function hoursStated(hours: OperatingHours | undefined): boolean {
  if (!hours) return false
  if (hours.is24Hours) return true
  return DISPLAY_ORDER.some((day) => {
    const entry = hours[day]
    return entry !== undefined && !entry.isClosed && entry.open !== ''
  })
}

export function StationSidebar({ station }: StationSidebarProps) {
  const [isCopied, setIsCopied] = React.useState(false)
  const [todayKey, setTodayKey] = React.useState<DayKey | null>(null)

  // Resolved after mount so the highlighted row reflects the visitor's day
  // rather than the day this page was statically generated.
  React.useEffect(() => {
    setTodayKey(DAY_KEYS[new Date().getDay()] ?? null)
  }, [])

  const fullAddress = [
    station.address.street,
    station.address.area,
    station.address.city,
    station.address.province,
  ]
    .filter(Boolean)
    .join(', ')

  /*
    Contact details only when they can be used. A sample listing's phone number
    was made up with the sample data — and a made-up number can belong to
    somebody real — and an example.pk website goes nowhere.
  */
  const isExample = isSampleListing(station.id)
  const phone = isExample ? null : (station.phone ?? null)
  const website = publicWebsite(station.website)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullAddress)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch {
      // Clipboard can be blocked by permissions; failing silently is fine here.
    }
  }

  const handleNavigate = () => openDirections(station)

  return (
    <div className="flex w-full flex-col gap-4">
      {/* ── Main action card ─────────────────────────────────── */}
      <div className="rounded-[28px] border border-ink/10 bg-white p-6 shadow-e4">
        <p className="mb-2.5 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-volt-ink">Get there</p>
        {/* No status badge: there is no live feed from the hardware, so
            "Available" would be a claim. "Verified" shows only when the plugpk
            team has checked the station (lib/station-verification.ts). */}
        <h2 className="mb-1.5 font-display text-[24px] leading-[1.1] text-ink">{station.name}</h2>
        {showsVerifiedBadge(station) ? <VerifiedBadge size="sm" verifiedAt={station.verifiedAt} className="mb-2.5" /> : null}

        <div className="mb-4">
          {station.reviewCount > 0 ? (
            <RatingStars
              rating={station.rating}
              reviewCount={station.reviewCount}
              size="sm"
              showNumber
              showCount
            />
          ) : (
            <p className="text-sm text-muted">No reviews yet</p>
          )}
        </div>

        <div className="mb-6 flex items-start gap-2">
          <MapPin size={16} className="mt-0.5 shrink-0 text-muted" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-muted">
            {fullAddress}
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copy address"
              className="ml-1.5 inline-flex translate-y-0.5 text-muted transition-colors hover:text-ink"
            >
              <MorphIcon
                active={isCopied}
                on={Check}
                off={Copy}
                size={14}
                className={cn('inline-flex', isCopied && 'text-green-500')}
              />
            </button>
          </p>
        </div>

        <div className="border-t border-ink/10" />

        <HoverButton
          type="button"
          onClick={handleNavigate}
          className="mt-6 flex h-[58px] w-full items-center justify-center gap-3 rounded-full bg-volt text-base font-semibold text-ink shadow-volt transition-colors duration-300 hover:bg-ink hover:text-white"
        >
          Navigate
          <AnimatedIcon motion="travel">
            <Navigation2 size={20} aria-hidden="true" />
          </AnimatedIcon>
        </HoverButton>

        <ActionTiles station={station} className="mt-3" />

        {/* On every station: the booking panel where the station takes
            bookings, otherwise a note and nearby chargers that do. */}
        {BOOKINGS_LIVE ? (
        <a
          href="#book"
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink text-[15px] font-semibold text-white transition-colors duration-300 hover:bg-volt hover:text-ink"
        >
          <CalendarCheck size={18} aria-hidden="true" />
          Book a slot
        </a>
        ) : null}
      </div>

      {/* ── Hours ────────────────────────────────────────────── */}
      <div className="rounded-[28px] border border-ink/10 bg-white p-6 shadow-e1">
        <h3 className="mb-4 flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-muted">
          <Clock size={15} className="text-ink" aria-hidden="true" />
          Operating hours
        </h3>

        {!hoursStated(station.operatingHours) ? (
          <p className="text-sm text-muted">Opening hours have not been given for this listing.</p>
        ) : station.operatingHours.is24Hours ? (
          <span className="inline-flex h-8 items-center gap-2 rounded-full border border-[#BFEBD1] bg-[#E9F8EF] px-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[#157A45]">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#157A45]" />
            Open 24 hours
          </span>
        ) : (
          <div className="flex flex-col gap-1">
            {DISPLAY_ORDER.map((day) => {
              const isToday = day === todayKey

              return (
                <div
                  key={day}
                  className={cn(
                    'flex items-center justify-between rounded-xl px-2.5 py-1.5',
                    isToday && 'bg-ink',
                  )}
                >
                  <span
                    className={cn(
                      'text-sm font-medium',
                      isToday ? 'text-white' : 'text-ink',
                    )}
                  >
                    {DAY_LABEL[day]}
                  </span>
                  <span
                    className={cn(
                      'font-mono text-sm',
                      isToday ? 'text-volt' : 'text-muted',
                    )}
                  >
                    {formatDay(station.operatingHours[day])}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* ── Contact ──────────────────────────────────────────── */}
      {phone || website ? (
        <div className="rounded-[28px] border border-ink/10 bg-white p-6 shadow-e1">
          <h3 className="mb-4 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-muted">Contact</h3>

          <div className="flex flex-col gap-3">
            {phone ? (
              <a
                href={`tel:${phone.replace(/\s/g, '')}`}
                className="flex items-center gap-3 font-mono text-sm text-ink transition-colors hover:underline"
              >
                <Phone size={16} className="shrink-0 text-ink" aria-hidden="true" />
                {phone}
              </a>
            ) : null}

            {website ? (
              <a
                href={website}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 truncate text-sm font-medium text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
              >
                <Globe size={16} className="shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {website.replace(/^https?:\/\//, '').replace(/\/$/, '')}
                </span>
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
