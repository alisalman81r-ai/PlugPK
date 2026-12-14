// src/components/business/portal-pages.ts
import { BOOKINGS_LIVE } from '@/lib/bookings-live'

/**
 * The business portal's pages, in sidebar order, with the name of each one's
 * icon.
 *
 * A plain module, not part of BusinessDashboardSidebar.tsx: that file is
 * 'use client', and the phone app's API (src/app/api/app/business) builds the
 * same menu on the server. The sidebar turns the icon names into components.
 */

export interface PortalPage {
  label: string
  href: string
  /** An AdmIcon name, or 'tag' for the one drawn with the shared icon set. */
  icon: string
  exact?: boolean
}

/*
  Kept short on purpose: one entry per job.
  - Profile opens from the account card at the foot of the sidebar (your name).
  - Availability is on Overview (the charger status board was on both pages);
    /business/availability redirects there. Closing the station is done under
    Opening hours › Holidays, maintenance and closures.
  - Payout accounts are reached from Bookings — they exist only for booking
    advances.
  - Application is reached from Overview, which shows a button while the owner
    has something left to do.
  The pages themselves are unchanged and still checked against permissions.
*/
export const BUSINESS_PAGES: PortalPage[] = [
  { label: 'Overview', href: '/business/dashboard', icon: 'grid', exact: true },
  { label: 'Chargers', href: '/business/chargers', icon: 'bolt' },
  // Hidden while bookings are off (lib/bookings-live.ts); the page redirects to Overview.
  ...(BOOKINGS_LIVE ? [{ label: 'Bookings', href: '/business/bookings', icon: 'calok' }] : []),
  { label: 'Pricing', href: '/business/pricing', icon: 'tag' },
  { label: 'Opening hours', href: '/business/schedule', icon: 'cal' },
  { label: 'Fault reports', href: '/business/faults', icon: 'alert' },
  { label: 'Reviews', href: '/business/reviews', icon: 'star' },
  { label: 'Analytics', href: '/business/analytics', icon: 'trend' },
  { label: 'Team', href: '/business/team', icon: 'users' },
]

/** The services side: where an application stands. The profile opens from the account card. */
export const SERVICE_PAGES: PortalPage[] = [{ label: 'Overview', href: '/business/services', icon: 'grid', exact: true }]

/** The charger pages this account may open (`pages` from allowedPages), or all but Team without access. */
export function chargerPagesFor(pages?: string[]): PortalPage[] {
  if (!pages) return BUSINESS_PAGES.filter((item) => item.href !== '/business/team')
  return BUSINESS_PAGES.filter((item) => pages.includes(item.href))
}
