// src/components/station/VerifiedBadge.tsx
import { formatVerifiedDate } from '@/lib/station-verification'
import { cn } from '@/lib/utils'

/*
  The "Verified by plugpk" badge: the plugpk charger character's face, small.

  Callers decide WHETHER to show it with showsVerifiedBadge
  (lib/station-verification.ts); this only draws it. The word "Verified" is
  real text, not part of the picture, so it reads at any size, can be
  translated and is announced by screen readers.

  Sizes:
    xs  — the face alone, 16 px, with a green tick: the corner of a map pin.
    sm  — face and "Verified", 20 px: cards, lists, route stops.
    md  — face and "Verified by plugpk", 24 px: the station page.

  The face is a square crop of the character (public/images/badges), served at
  2× and 3× so it stays sharp on phones.
*/

/**
 * Which character: the charger for stations, the same charger in plugpk
 * overalls with a spanner for services (installers, suppliers, roadside help).
 */
export type VerifiedKind = 'station' | 'service'

const FACES: Record<VerifiedKind, { src: string; srcSet: string; tile: boolean }> = {
  station: {
    src: '/images/badges/verified-face-32.webp',
    srcSet: '/images/badges/verified-face-32.webp 32w, /images/badges/verified-face-64.webp 64w, /images/badges/verified-face-128.webp 128w',
    // A square tile: an outline keeps its white edge visible on white.
    tile: true,
  },
  service: {
    src: '/images/badges/verified-service-face-32.webp',
    srcSet:
      '/images/badges/verified-service-face-32.webp 32w, /images/badges/verified-service-face-64.webp 64w, /images/badges/verified-service-face-128.webp 128w',
    // A cut-out (the cap gives it its own outline), so no ring.
    tile: false,
  },
}

export type VerifiedBadgeSize = 'xs' | 'sm' | 'md'

export interface VerifiedBadgeProps {
  /** ISO date of the team's check, for the tooltip. */
  verifiedAt?: string
  size?: VerifiedBadgeSize
  /** Station (default) or service: which character, and the wording. */
  kind?: VerifiedKind
  /** On a dark surface (the station page header): a light outline instead of a dark one. */
  onDark?: boolean
  className?: string
}

export function verifiedTitle(verifiedAt?: string, kind: VerifiedKind = 'station'): string {
  const what = kind === 'service' ? 'Verified service by plugpk' : 'Verified by plugpk'
  return verifiedAt ? `${what} · checked ${formatVerifiedDate(verifiedAt)}` : what
}

/** The face on its own. */
function Face({ px, onDark, kind }: { px: number; onDark?: boolean; kind: VerifiedKind }) {
  const face = FACES[kind]
  return (
    // A plain <img>: a 1–7 KB local file at a fixed size gains nothing from the
    // image optimiser, and a map pin renders hundreds of these.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={face.src}
      srcSet={face.srcSet}
      sizes={`${px}px`}
      width={px}
      height={px}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      className={cn('block shrink-0', face.tile && 'rounded-[28%]', face.tile && (onDark ? 'ring-1 ring-white/25' : 'ring-1 ring-ink/15'))}
      style={{ width: px, height: px }}
    />
  )
}

/** The whole standing character, holding its Verified sign. */
const FULL: Record<VerifiedKind, { src: string; srcSet: string; ratio: number }> = {
  station: {
    src: '/images/badges/verified-station-full-360.webp',
    srcSet:
      '/images/badges/verified-station-full-180.webp 141w, /images/badges/verified-station-full-360.webp 283w, /images/badges/verified-station-full-540.webp 425w',
    ratio: 955 / 1214,
  },
  service: {
    src: '/images/badges/verified-service-full-360.webp',
    srcSet:
      '/images/badges/verified-service-full-180.webp 139w, /images/badges/verified-service-full-360.webp 278w, /images/badges/verified-service-full-540.webp 417w',
    ratio: 1007 / 1303,
  },
}

/** The full character at 180 px tall (plenty for the admin's ~92 px preview at 2×). */
export const VERIFIED_FULL_SMALL: Record<VerifiedKind, string> = {
  station: '/images/badges/verified-station-full-180.webp',
  service: '/images/badges/verified-service-full-180.webp',
}

export interface VerifiedMascotProps {
  verifiedAt?: string
  kind?: VerifiedKind
  /** Height of the character in px. */
  height?: number
  /** On a dark surface: a soft light glow behind it so the dark shoes and arms still read. */
  onDark?: boolean
  /** "Checked 24 Nov 2026" under the figure; off where space is tight (cards). */
  showDate?: boolean
  className?: string
}

/**
 * The full character standing with its sign, and the check date under it.
 * For the station and service pages, where there is room; pins and cards use
 * the small VerifiedBadge, since a whole figure at 16 px is a smudge.
 */
export function VerifiedMascot({
  verifiedAt,
  kind = 'station',
  height = 170,
  onDark = false,
  showDate = true,
  className,
}: VerifiedMascotProps) {
  const full = FULL[kind]
  const width = Math.round(height * full.ratio)
  const title = verifiedTitle(verifiedAt, kind)
  return (
    <figure className={cn('m-0 inline-flex flex-col items-center', className)} title={title}>
      <span className="relative inline-block" style={{ width, height }}>
        {onDark ? (
          <span
            aria-hidden="true"
            className="absolute inset-x-[-30%] bottom-[-6%] top-[8%] -z-[1] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,.22),rgba(212,255,58,.08)_55%,transparent_75%)] blur-[4px]"
          />
        ) : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={full.src}
          srcSet={full.srcSet}
          sizes={`${width}px`}
          width={width}
          height={height}
          alt={kind === 'service' ? 'Verified service by plugpk' : 'Verified by plugpk'}
          decoding="async"
          draggable={false}
          className="block h-full w-full select-none object-contain drop-shadow-[0_10px_14px_rgba(0,0,0,.35)]"
        />
      </span>
      {verifiedAt && showDate ? (
        <figcaption className={cn('mt-2 font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em]', onDark ? 'text-white/60' : 'text-muted')}>
          Checked {formatVerifiedDate(verifiedAt)}
        </figcaption>
      ) : null}
    </figure>
  )
}

export function VerifiedBadge({ verifiedAt, size = 'sm', kind = 'station', onDark = false, className }: VerifiedBadgeProps) {
  const title = verifiedTitle(verifiedAt, kind)

  if (size === 'xs') {
    return (
      <span role="img" aria-label={title} title={title} className={cn('relative inline-flex shrink-0', className)}>
        <Face px={16} onDark={onDark} kind={kind} />
        {/* The tick says "verified" where there is no room for the word. */}
        <span
          aria-hidden="true"
          className="absolute -bottom-[3px] -right-[3px] grid h-[9px] w-[9px] place-items-center rounded-full bg-[#12a150] ring-[1.5px] ring-white"
        >
          <svg viewBox="0 0 12 12" className="h-[6px] w-[6px]" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="m2.5 6.3 2.2 2.2 4.8-5" />
          </svg>
        </span>
      </span>
    )
  }

  const md = size === 'md'
  return (
    <span
      title={title}
      className={cn(
        'inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold leading-none',
        md ? 'gap-2 py-[3px] pl-[3px] pr-3 text-[13px]' : 'gap-1.5 py-[2px] pl-[2px] pr-2 text-[11.5px]',
        onDark ? 'bg-white/10 text-white ring-1 ring-white/20' : 'bg-[#12a150]/[0.09] text-[#0b6b37] ring-1 ring-[#12a150]/25',
        className,
      )}
    >
      <Face px={md ? 24 : 18} onDark={onDark} kind={kind} />
      <span>{md ? (kind === 'service' ? 'Verified service' : 'Verified by plugpk') : 'Verified'}</span>
      <span className="sr-only">{verifiedAt ? `, checked ${formatVerifiedDate(verifiedAt)}` : ''}</span>
    </span>
  )
}
