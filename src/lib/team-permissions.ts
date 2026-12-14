// src/lib/team-permissions.ts
import { BOOKINGS_LIVE } from '@/lib/bookings-live'

/**
 * What an operator may do on a charger listing, and what only its owner may.
 *
 * One list, read by the server checks (portal-access.ts), the portal pages,
 * the sidebar and the team form, so what an operator is shown and what the
 * server lets them do can never drift apart. A plain module: no server or
 * client imports, safe on both sides.
 *
 * An owner holds every permission on their own listings, always. An operator
 * holds exactly the ones the owner ticked, on the listings the owner chose.
 * OWNER_ONLY things are never grantable: an operator who could change the
 * payout account could redirect a station's takings, and one who could manage
 * the team could make themselves its owner in all but name.
 */

export const TEAM_PERMISSIONS = [
  'station',
  'chargers',
  'availability',
  'schedule',
  'slots',
  'bookings',
  'pricing',
  'reviews',
  'analytics',
] as const

export type TeamPermission = (typeof TEAM_PERMISSIONS)[number]

/** The two sections that exist only for bookings (lib/bookings-live.ts). */
const BOOKING_ONLY: readonly TeamPermission[] = ['slots', 'bookings']

/**
 * The sections an owner is shown and can tick. While bookings are off the two
 * booking sections are hidden, not removed: a grant keeps them, and they come
 * back as they were when BOOKINGS_LIVE is turned on.
 */
export const VISIBLE_PERMISSIONS: readonly TeamPermission[] = TEAM_PERMISSIONS.filter((p) => BOOKINGS_LIVE || !BOOKING_ONLY.includes(p))

/** Granted to nobody but the owner. Checked by key, so they can never appear in a grant. */
export type OwnerOnly = 'payouts' | 'application' | 'team' | 'add-listing'

/** Anything a portal page or action can require. */
export type PortalNeed = TeamPermission | OwnerOnly

export interface PermissionInfo {
  label: string
  /** One line for the team form: what ticking it allows. */
  hint: string
}

export const PERMISSION_INFO: Record<TeamPermission, PermissionInfo> = {
  station: { label: 'Station details', hint: 'Name, address, map pin, description and photos.' },
  chargers: { label: 'Chargers', hint: 'Add and edit chargers, connector types, power and ports.' },
  availability: { label: 'Availability', hint: 'Mark chargers working, under maintenance or not working, and handle fault reports from drivers.' },
  schedule: { label: 'Opening hours', hint: 'Opening hours, holidays, maintenance and closures.' },
  slots: { label: 'Booking rules', hint: 'Booking hours, cancellation rules and how often bookings start.' },
  bookings: { label: 'Bookings', hint: 'Accept, decline, reschedule, check drivers in, and see their receipts and invoices.' },
  pricing: { label: 'Pricing', hint: BOOKINGS_LIVE ? 'Price per kWh, booking advance and other fees.' : 'Price per kWh and prices by time of day.' },
  reviews: { label: 'Reviews', hint: 'See what drivers say about the station.' },
  analytics: { label: 'Analytics', hint: BOOKINGS_LIVE ? 'Views, bookings, energy, revenue and peak hours.' : 'How many drivers view and find the station.' },
}

export const OWNER_ONLY_INFO: Record<OwnerOnly, string> = {
  payouts: 'Payout accounts',
  application: 'Application and documents',
  team: 'Team and operators',
  'add-listing': 'Adding new stations',
}

/** The two roles from the brief, as starting points the owner can then adjust. */
export const ROLE_PRESETS: { key: 'admin' | 'staff'; label: string; hint: string; permissions: TeamPermission[] }[] = [
  {
    key: 'admin',
    label: 'Operator admin',
    hint: 'Runs the station day to day: everything except payouts, documents and the team.',
    permissions: [...TEAM_PERMISSIONS],
  },
  {
    key: 'staff',
    label: 'Station staff',
    hint: BOOKINGS_LIVE ? 'On site: keeps availability current and handles bookings.' : 'On site: keeps availability and opening hours current.',
    permissions: ['availability', 'schedule', 'bookings'],
  },
]

/** Which preset a set of permissions matches exactly, or 'custom'. */
export function presetFor(permissions: readonly TeamPermission[]): 'admin' | 'staff' | 'custom' {
  const set = new Set(permissions)
  for (const preset of ROLE_PRESETS) {
    if (preset.permissions.length === set.size && preset.permissions.every((p) => set.has(p))) return preset.key
  }
  return 'custom'
}

export function isTeamPermission(value: unknown): value is TeamPermission {
  return typeof value === 'string' && (TEAM_PERMISSIONS as readonly string[]).includes(value)
}

/** A stored or submitted grant, cleaned: known keys only, no duplicates, in canonical order. */
export function cleanPermissions(value: unknown): TeamPermission[] {
  let list: unknown = value
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  const wanted = new Set(list.filter(isTeamPermission))
  return TEAM_PERMISSIONS.filter((p) => wanted.has(p))
}

export type PortalRole = 'owner' | 'operator'

/** What the signed-in account may do on the listing a page is showing. */
export interface PortalAccess {
  role: PortalRole
  /** Every TeamPermission for an owner; the grant for an operator. */
  permissions: TeamPermission[]
  /** The owner's name, for the operator's "You are helping …" line. */
  ownerName: string
}

export function can(access: Pick<PortalAccess, 'role' | 'permissions'>, need: PortalNeed): boolean {
  if (access.role === 'owner') return true
  return isTeamPermission(need) && access.permissions.includes(need)
}

/**
 * The charger-side pages and what each needs. The sidebar shows only the
 * pages the account may open, and each page checks the same need on the
 * server (requireOwnerPortal). Overview is open to everyone on the listing.
 */
export const PAGE_NEEDS: Record<string, PortalNeed | null> = {
  '/business/dashboard': null,
  '/business/profile': 'station',
  '/business/chargers': 'chargers',
  '/business/availability': 'availability',
  '/business/schedule': 'schedule',
  '/business/bookings': 'bookings',
  // Handling a report usually ends in taking the charger out of service, which is an Availability change.
  '/business/faults': 'availability',
  '/business/pricing': 'pricing',
  '/business/payouts': 'payouts',
  '/business/application': 'application',
  '/business/reviews': 'reviews',
  '/business/analytics': 'analytics',
  '/business/team': 'team',
}

/** The pages this access opens, for the sidebar. */
export function allowedPages(access: Pick<PortalAccess, 'role' | 'permissions'>): string[] {
  return Object.entries(PAGE_NEEDS)
    .filter(([, need]) => need === null || can(access, need))
    .map(([href]) => href)
}

/** A need as words for a sentence ("pricing", "payout accounts"), or null for an unknown key. */
export function needLabel(need: string): string | null {
  if (isTeamPermission(need)) return PERMISSION_INFO[need].label.toLowerCase()
  if (need in OWNER_ONLY_INFO) return OWNER_ONLY_INFO[need as OwnerOnly].toLowerCase()
  return null
}

/** "Station details, Bookings and Analytics". */
export function describePermissions(permissions: readonly TeamPermission[]): string {
  // Hidden sections are not named (see VISIBLE_PERMISSIONS).
  const shown = permissions.filter((p) => VISIBLE_PERMISSIONS.includes(p))
  const labels = shown.map((p) => PERMISSION_INFO[p].label)
  if (labels.length === 0) return 'No sections yet'
  if (labels.length === VISIBLE_PERMISSIONS.length) return 'Every section'
  if (labels.length === 1) return labels[0]!
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}
