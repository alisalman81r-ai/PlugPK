// src/lib/app-portal/business-home.ts
import 'server-only'

import { listingState } from '@/components/business/listing-state'
import { chargerPagesFor, SERVICE_PAGES, type PortalPage } from '@/components/business/portal-pages'
import { chargerLabel } from '@/lib/charger-host'
import { LIVE_STATUSES, NOT_REPORTED, REPORT_FRESH_HOURS, STATUS_HINT, STATUS_LABEL } from '@/lib/charger-status'
import { SERVICE_CATEGORY_META, SITE_CONFIG } from '@/lib/constants'
import type { PhotoStatus } from '@/lib/db/business-listing'
import { loadOwnerPortal, type OwnerPortal } from '@/lib/db/business-queries'
import { getApplications } from '@/lib/db/listing-application-queries'
import { isListingFeeRequired } from '@/lib/db/listing-fee'
import { hostChargerLive } from '@/lib/db/live-status'
import { countPortalSides, loadServicePortal, type ServicePortal } from '@/lib/db/service-owner-queries'
import { applicationProgress, type StepState } from '@/lib/listing-application'
import { describeHours } from '@/lib/service-hours'
import { allowedPages, can, needLabel } from '@/lib/team-permissions'
import type { ServiceCategory } from '@/lib/types'
import { formatRelativeTime } from '@/lib/utils'
import { safeHref } from '@/lib/validate'

/**
 * `businessHome`: the business portal's home in the phone app
 * (lib/screens/business/sections/core/portal.dart).
 *
 * The same reads and the same words as the website's /business front door
 * (business/page.tsx), the portal frame (BusinessDashboardSidebar.tsx) and the
 * Overview of the side shown (business/dashboard/page.tsx and
 * business/services/page.tsx), as JSON. Tones are the website's pill tones
 * without the prefix: ok, warn, bad, unk.
 */

type User = OwnerPortal['user']
type Side = 'chargers' | 'services'

/** The address used for every written enquiry on the site. */
const SUPPORT = SITE_CONFIG.email

export async function businessHome(
  user: User,
  query: { side?: string; listing?: string; service?: string; denied?: string },
) {
  const sides = await countPortalSides(user.id)
  if (sides.chargers === 0 && sides.services === 0) return { ok: true, partner: false, front: FRONT_DOOR }

  // The side asked for when the account has it; else the only one it has,
  // or chargers first, as the website does before its portal cookie is set.
  const asked = query.side === 'services' || query.side === 'chargers' ? query.side : undefined
  const has = { chargers: sides.chargers > 0, services: sides.services > 0 }
  const side: Side = asked && has[asked] ? asked : has.chargers ? 'chargers' : 'services'

  if (side === 'chargers') {
    const portal = await loadOwnerPortal(user, query.listing)
    // Counted a seat whose owner has no listing left: the services side, or the front door.
    if (!portal) {
      const services = has.services ? await loadServicePortal(user, query.service) : null
      return services ? serviceHome(services) : { ok: true, partner: false, front: FRONT_DOOR }
    }
    return chargerHome(portal, query.denied)
  }

  const portal = await loadServicePortal(user, query.service)
  return portal ? serviceHome(portal) : { ok: true, partner: false, front: FRONT_DOOR }
}

// ─── Not partnered up yet (business/page.tsx) ───────────────────────────

const FRONT_DOOR = {
  title: 'What would you like to list?',
  lead: 'Your portal opens here once you have a listing. Charger hosts and service providers both manage theirs from this one portal — and if you do both, you can switch between them.',
  sides: [
    {
      key: 'chargers',
      title: 'List a charger',
      body: 'Hotels, restaurants, offices and homes with EV chargers. Drivers find you on the map.',
      href: '/business/signup',
      cta: 'List your charger',
    },
    {
      key: 'services',
      title: 'List a service',
      body: 'Workshops, home charger installers, dealers and roadside assistance. Drivers find you in the services directory.',
      href: '/services/list',
      cta: 'List your service',
    },
  ],
}

const menu = (pages: PortalPage[]) => pages.map(({ label, href, icon }) => ({ label, href, icon }))

// ─── The charger side (business/dashboard/page.tsx) ─────────────────────

const STATUS = {
  pending: {
    label: 'Under review',
    note: 'Submitted and waiting to be checked by a person. It is not on the map yet — the outcome will appear here.',
    tone: 'warn',
  },
  approved: { label: 'Live on the map', note: 'Approved and visible to drivers at the coordinates below.', tone: 'ok' },
  rejected: {
    label: 'Not approved',
    note: 'This listing was not approved. Editing it sends it back for another review.',
    tone: 'bad',
  },
} as const

const PHOTO_STATE: Record<PhotoStatus, { label: string; tone: string }> = {
  pending: { label: 'Photo awaiting review', tone: 'warn' },
  approved: { label: 'Photo approved', tone: 'ok' },
  'needs-better-photo': { label: 'Needs a better photo', tone: 'bad' },
}

/** The website's step colours (`.stepc.is-done` …) as the app's tones. */
const STEP_STATE: Record<StepState, { label: string; tone: string }> = {
  done: { label: 'Complete', tone: 'ok' },
  waiting: { label: 'Being confirmed', tone: 'warn' },
  missing: { label: 'Needed from you', tone: 'miss' },
  refused: { label: 'Not accepted — send again', tone: 'bad' },
}

function photoState(photo: string | undefined, status: PhotoStatus | undefined) {
  if (!photo) return { label: 'No photo yet', tone: 'unk' }
  // A photo saved before review existed has no status; the listing being approved was its review.
  return PHOTO_STATE[status ?? 'approved'] ?? PHOTO_STATE.pending
}

async function chargerHome(portal: OwnerPortal, deniedKey: string | undefined) {
  const { user, listings, listing: selected, access, accessById } = portal
  // The application and its payment are the owner's business, not an operator's.
  const owned = listings.filter((item) => accessById[item.id]?.role === 'owner')
  const [applications, chargerLive] = await Promise.all([
    getApplications(owned.map((item) => item.id)),
    hostChargerLive({ kind: 'business', businessId: selected.id, chargers: selected.chargers }),
  ])
  const operating = access.role === 'operator'
  const owner = access.ownerName || 'the owner'
  const deniedLabel = deniedKey ? needLabel(deniedKey) : null
  const many = listings.length > 1
  const live = listings.filter((item) => item.status === 'approved').length
  const reviewing = listings.filter((item) => item.status === 'pending').length
  const selectedPorts = selected.chargers.reduce((sum, c) => sum + (c.ports || 0), 0)
  const ordered = [selected, ...listings.filter((item) => item.id !== selected.id)]

  const statusBoard =
    selected.chargers.length > 0 && can(access, 'availability')
      ? {
          businessId: selected.id,
          sub: `${many ? `${selected.businessName} · ` : ''}Available, occupied, reserved, offline or out of service — drivers see it on your listing and the map`,
          chargers: selected.chargers.map((charger, index) => {
            const row = chargerLive[index]
            return {
              // The same positional id the server gives a charger saved before ids existed.
              id: charger.id ?? `c-legacy-${index}`,
              label: chargerLabel(charger, index),
              reported: row?.reported ?? null,
              reportedAt: row?.reportedAt ?? null,
              live: row?.live ?? NOT_REPORTED,
              ports: Math.max(1, charger.ports || 1),
              free: row?.free ?? null,
            }
          }),
          statuses: LIVE_STATUSES.map((value) => ({
            value,
            label: STATUS_LABEL[value],
            hint: STATUS_HINT[value],
            freshHours: REPORT_FRESH_HOURS[value],
          })),
          shownLabels: STATUS_LABEL,
        }
      : null

  return {
    ok: true,
    partner: true,
    side: 'chargers',
    charger: {
      listing: {
        id: selected.id,
        name: selected.businessName,
        type: selected.businessType,
        city: selected.city,
        status: selected.status,
      },
      listingState: { label: listingState(selected.status).label },
      listings: listings.map((item) => ({
        id: item.id,
        name: item.businessName,
        status: item.status,
        state: { label: listingState(item.status).label },
      })),
      canSwitch: portal.hasServices,
      access: { role: access.role, ownerName: access.ownerName, canAddListing: portal.ownsAny },
      menu: menu(chargerPagesFor(allowedPages(access))),
    },
    overview: {
      ok: true,
      title: operating ? 'Stations you operate' : 'Your listings',
      subtitle: operating ? `For ${owner} · ${user.email}` : user.email,
      denied: deniedLabel
        ? {
            title: `You don’t have access to ${deniedLabel} on this station.`,
            body: operating ? `Ask ${owner} to give it to you under Team.` : '',
          }
        : null,
      many,
      kpis: [
        {
          label: 'Live on the map',
          value: live,
          suffix: many ? ` / ${listings.length}` : null,
          note: live ? (live === 1 ? 'Drivers can find it' : 'Drivers can find them') : 'Not on the map yet',
          dot: live ? 'ok' : 'warn',
          lit: true,
        },
        {
          label: 'Under review',
          value: reviewing,
          note: reviewing ? 'Checked by a person' : 'Nothing waiting',
          dot: reviewing ? 'warn' : 'ok',
        },
        { label: 'Chargers', value: selected.chargers.length, note: many ? selected.businessName : 'On this listing' },
        { label: 'Ports', value: selectedPorts, note: 'Cars that can charge at once' },
      ],
      statusBoard,
      listings: ordered.map((business) => {
        const state = STATUS[business.status as keyof typeof STATUS] ?? STATUS.pending
        const mine = accessById[business.id]
        const application = mine?.role === 'owner' ? applications.get(business.id) : undefined
        const progress = application ? applicationProgress(application, business.businessType, isListingFeeRequired()) : null
        const waitingOnOwner = business.status === 'pending' && Boolean(progress?.needsOwner)
        const flagged = business.chargers.some(
          (charger) => charger.photoStatus === 'needs-better-photo' || charger.portPhotoStatus === 'needs-better-photo',
        )
        return {
          id: business.id,
          name: business.businessName,
          picked: business.id === selected.id && many,
          address: `${business.address ? `${business.address}, ` : ''}${business.city}`,
          chip: waitingOnOwner ? { label: 'Action needed', tone: 'warn' } : { label: state.label, tone: state.tone },
          note: waitingOnOwner
            ? progress?.payment === 'refused'
              ? 'Your payment could not be confirmed. Send it again and the review carries on from where it stopped.'
              : 'Not submitted for review yet — finish the verification and payment below and it goes straight to the review team.'
            : state.note,
          steps: progress
            ? [
                { label: 'Verification', icon: 'shield', state: progress.identity },
                { label: 'Listing fee', icon: 'banknote', state: progress.payment },
              ].map((step) => ({
                label: step.label,
                icon: step.icon,
                tone: STEP_STATE[step.state].tone,
                stateLabel: STEP_STATE[step.state].label,
              }))
            : null,
          paymentNote: progress?.paymentNote ?? null,
          ownerTurn: Boolean(progress?.needsOwner) && business.status !== 'approved',
          rejected:
            business.status === 'rejected'
              ? {
                  reason: business.reviewNote ?? 'No reason was recorded.',
                  email: SUPPORT,
                  subject: `Listing: ${business.businessName}`,
                }
              : null,
          flagged: flagged && business.status !== 'rejected',
          pin:
            business.lat !== null && business.lng !== null
              ? `${business.lat.toFixed(5)}, ${business.lng.toFixed(5)}`
              : 'Not set — cannot appear on the map',
          phone: business.phone || null,
          // safeHref: a website stored before input was checked could be a javascript: link.
          website: safeHref(business.website),
          chargerCount: business.chargers.length,
          portCount: business.chargers.reduce((sum, c) => sum + (c.ports || 0), 0),
          chargers: business.chargers.map((charger) => {
            const port = charger.portPhoto ? photoState(charger.portPhoto, charger.portPhotoStatus) : null
            return {
              spec: `${charger.connectorType} · ${charger.maxPowerKw}kW ×${charger.ports}`,
              photo: photoState(charger.photo, charger.photoStatus),
              port: port ? { label: `Port: ${port.label.replace(/^Photo /, '')}`, tone: port.tone } : null,
            }
          }),
          canStation: Boolean(mine && can(mine, 'station')),
          canChargers: Boolean(mine && can(mine, 'chargers')),
          submitted: `Submitted ${formatRelativeTime(business.createdAt)}${
            business.reviewedAt && business.status !== 'pending' ? ` · reviewed ${formatRelativeTime(business.reviewedAt)}` : ''
          }`,
        }
      }),
    },
  }
}

// ─── The services side (business/services/page.tsx) ─────────────────────

const SERVICE_STATUS = {
  pending: {
    label: 'Under review',
    note: 'Submitted and waiting to be checked by a person. It is not in the directory yet — the outcome will appear here.',
    tone: 'warn',
  },
  approved: {
    label: 'Live in the directory',
    note: 'Approved and listed under your category, where drivers searching for what you do can find you.',
    tone: 'ok',
  },
  rejected: {
    label: 'Not approved',
    note: 'This listing was not approved. Editing it sends it back for another review.',
    tone: 'bad',
  },
} as const

function categoryLabel(category: string): string {
  return SERVICE_CATEGORY_META[category as ServiceCategory]?.label ?? category
}

function serviceHome(portal: ServicePortal) {
  const { services, service: selected } = portal
  const ordered = [selected, ...services.filter((item) => item.id !== selected.id)]
  const live = services.filter((item) => item.status === 'approved').length
  const review = services.filter((item) => item.status === 'pending').length
  const refused = services.filter((item) => item.status === 'rejected').length
  const directoryHref = (s: { category: string; slug: string; status: string }) =>
    s.status === 'approved' ? `/services/${s.category}/${s.slug}` : null

  return {
    ok: true,
    partner: true,
    side: 'services',
    service: {
      service: { id: selected.id, name: selected.name },
      services: services.map((item) => ({ id: item.id, name: item.name })),
      hasChargers: portal.hasChargers,
      menu: menu(SERVICE_PAGES),
    },
    overview: {
      ok: true,
      title: 'Your services',
      subtitle: portal.user.email,
      publicHref: directoryHref(selected),
      stats: [
        { label: 'Listings', value: services.length, sub: 'On this account', lit: true },
        { label: 'Live', value: live, sub: 'In the directory', dot: 'ok' },
        { label: 'Under review', value: review, sub: 'Checked by a person', dot: review ? 'warn' : null },
        { label: 'Not approved', value: refused, sub: refused ? 'Edit to resubmit' : 'Nothing refused', dot: refused ? 'bad' : null },
      ],
      services: ordered.map((service) => {
        const state = SERVICE_STATUS[service.status as keyof typeof SERVICE_STATUS] ?? SERVICE_STATUS.pending
        return {
          id: service.id,
          name: service.name,
          categoryLabel: categoryLabel(service.category),
          city: service.city,
          status: service.status,
          listingState: listingState(service.status).label,
          current: service.id === selected.id && services.length > 1,
          state: { label: state.label, tone: state.tone, note: state.note },
          rejected:
            service.status === 'rejected'
              ? { reason: service.reviewNote ?? 'No reason was recorded.', email: SUPPORT, subject: `Service: ${service.name}` }
              : null,
          address: [service.street, service.area, service.city].filter(Boolean).join(', '),
          applied: `Applied ${formatRelativeTime(service.createdAt)}`,
          description: service.description,
          phone: service.phone || null,
          whatsapp: service.whatsapp || null,
          email: service.email || null,
          website: safeHref(service.website),
          social: safeHref(service.socialUrl),
          hours: describeHours(service.operatingHours),
          pricing: service.pricing || null,
          directoryHref: directoryHref(service),
        }
      }),
    },
  }
}
