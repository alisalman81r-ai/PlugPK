// src/components/map/layout.ts
//
// Measures shared by the map page and its loading state. A plain module, so
// the server-rendered loading.tsx can read them (a 'use client' module's
// exports reach a Server Component as references, not values).

/**
 * The map stage: the whole screen under the navbar. On a phone the fixed tab
 * bar (4rem plus the safe area) is taken off too, so the bottom of the map and
 * the station card docked above the tab bar are never behind it.
 */
export const MAP_STAGE =
  'h-[calc(100dvh-var(--nav-h)-4rem-env(safe-area-inset-bottom))] min-h-[480px] lg:h-[calc(100dvh-var(--nav-h))] lg:min-h-[620px]'

/** The station list's width beside the map, from lg. */
export const PANEL_WIDTH = 400
/** Its inset from the stage's left edge. */
export const PANEL_GUTTER = 16

/**
 * .scard2 / .card--hover: the card rises 4px on the `translate` property, so
 * it never fights the GSAP `y` (transform) its entrance leaves behind.
 * transition: translate .45s e-out, box-shadow .45s e-out, border-color .3s.
 */
export const SCARD_HOVER =
  '[transition:translate_.45s_cubic-bezier(.16,1,.3,1),box-shadow_.45s_cubic-bezier(.16,1,.3,1),border-color_.3s] hover:[translate:0_-4px] hover:border-ink/[.18] hover:shadow-e2'
