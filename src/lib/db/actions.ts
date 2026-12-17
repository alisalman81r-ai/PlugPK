// src/lib/db/actions.ts
'use server'

import type { Prisma } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'node:crypto'

import { parseAmenities } from '@/lib/amenities'
import { CONNECTOR_TYPES, SERVICE_CATEGORY_KEYS } from '@/lib/constants'
import { normalizeServiceProfile } from '@/lib/service-profile'
import { nextVerification } from '@/lib/station-verification'
import { isUploadUrl, parsePostPhotos } from '@/lib/upload-urls'
import type { ConnectorStatus, StationStatus, VenueType } from '@/lib/types'
import { createSlug } from '@/lib/utils'
import { checkEmail, checkPhone, checkText, checkWebsite, isInPakistan } from '@/lib/validate'

import { assertAdmin, type AdminActor } from './admin-access'
import { logAdminAction } from './audit'
import { prisma } from './client'
import { readServiceDetails } from './service-details'
import { discard } from './upload-store'
import { checkLimits, retryMessage } from './rate-limit'
import { getCurrentUser } from './session-actions'

/**
 * Every write in the product goes through this file.
 *
 * Server Actions are POST endpoints with generated URLs — reachable by
 * anything that learns the URL, not only by the page that rendered the form.
 * The layout's session check guards *rendering*, not *invocation*, so each
 * action re-checks the session itself. Skipping that would leave the whole
 * database writable by an unauthenticated request.
 *
 * ── Every admin action answers, none of them throws ───────────────────
 *
 * A thrown error from a server action reaches the client as a rejected promise
 * with the message stripped in production. The controls that call these were
 * written against `{ ok, message }`, so a throw left a "deleting" spinner
 * turning forever or dropped the operator onto the error page. An expired
 * session, a row somebody else already deleted and a bad field are all
 * ordinary outcomes here, and each comes back as a sentence.
 */

export interface ActionResult {
  ok: boolean
  message?: string
  /** The new record's id, when the action created one. */
  id?: string
}

const DENIED: ActionResult = {
  ok: false,
  message: 'Your Super Admin session has expired. Sign in again and retry.',
}

/** The operator, or null when the caller is not one. Never throws. */
async function actor(): Promise<AdminActor | null> {
  try {
    return await assertAdmin()
  } catch {
    return null
  }
}

/** Prisma's "record to update/delete does not exist". */
function isNotFound(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2025'
}

/** Prisma's unique-constraint violation. */
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002'
}

/** The last resort, logged so the cause is not lost with the stack. */
function unexpected(where: string, error: unknown): ActionResult {
  console.error(`[admin] ${where} failed`, error)
  return { ok: false, message: 'Something went wrong saving that. Nothing was changed; try again.' }
}

/**
 * Public pages read from the database, so a write has to invalidate their
 * cached output or the site keeps serving the previous version until a
 * redeploy. Listed explicitly rather than nuking the whole cache.
 */
function revalidateStationSurfaces(slug?: string) {
  revalidatePath('/')
  revalidatePath('/map')
  revalidatePath('/routes')
  if (slug) revalidatePath(`/station/${slug}`)
}

function revalidateServiceSurfaces(category?: string, slug?: string) {
  revalidatePath('/')
  revalidatePath('/services')
  if (category) revalidatePath(`/services/${category}`)
  if (category && slug) revalidatePath(`/services/${category}/${slug}`)
}

/**
 * Settles the open reports on content that has just been removed, or that an
 * admin has looked at and decided to keep (dismissed).
 */
function settleReports(where: Prisma.CommunityReportWhereInput, resolution: 'removed' | 'dismissed') {
  return prisma.communityReport.updateMany({
    where: { ...where, status: 'new' },
    data: { status: 'resolved', resolution, resolvedAt: new Date() },
  })
}

function revalidateCommunitySurfaces(slug?: string) {
  revalidatePath('/')
  revalidatePath('/community')
  if (slug) revalidatePath(`/community/post/${slug}`)
}

// ─── Shared field readers ───────────────────────────

function readNumber(form: FormData, key: string, fallback = 0): number {
  const value = Number(form.get(key))
  return Number.isFinite(value) ? value : fallback
}

function readString(form: FormData, key: string): string {
  const value = form.get(key)
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Coordinates that will actually put a pin in the right country.
 *
 * Both of these forms used to run the fields through Number() with 0 as the
 * fallback, so a blank or mistyped latitude saved as 0,0 — a pin in the Gulf
 * of Guinea, and a station that the route planner could never reach. A blank
 * is now refused, and so is anything outside Pakistan's bounding box. A pair
 * that would be inside if swapped says so, because that is the usual mistake.
 */
function readCoordinates(form: FormData): { ok: true; lat: number; lng: number } | { ok: false; message: string } {
  const rawLat = readString(form, 'lat')
  const rawLng = readString(form, 'lng')
  if (!rawLat || !rawLng) {
    return { ok: false, message: 'Enter both latitude and longitude — without them it cannot be placed on the map.' }
  }
  const lat = Number(rawLat)
  const lng = Number(rawLng)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ok: false, message: 'Latitude and longitude must be decimal numbers, e.g. 31.5497 and 74.3436.' }
  }
  if (!isInPakistan(lat, lng)) {
    if (isInPakistan(lng, lat)) {
      return { ok: false, message: 'Those coordinates look swapped — latitude is the smaller number (about 24–37) in Pakistan.' }
    }
    return {
      ok: false,
      message: 'Those coordinates are outside Pakistan. Latitude should be between 23 and 37.5, longitude between 60.5 and 78.',
    }
  }
  return { ok: true, lat, lng }
}

/**
 * A slug that is safe in a URL, from what was typed or from the fallback.
 * The typed value is normalised too: a space or a capital in a hand-entered
 * slug used to be stored as-is and produced a link that 404'd.
 */
function readSlug(form: FormData, fallback: string): string {
  return createSlug(readString(form, 'slug') || fallback).replace(/^-+|-+$/g, '')
}

// ─── Stations ───────────────────────────────────────

const STATION_STATUSES: StationStatus[] = ['available', 'limited', 'offline', 'unknown', 'coming-soon']
const VENUE_TYPES: VenueType[] = [
  'standalone',
  'hotel',
  'restaurant',
  'mall',
  'office',
  'dealership',
  'service-center',
  'home',
  'other',
]

/**
 * The station form's Opening hours section, as the stored JSON.
 *
 * Three answers: not known (`{}`, which the public page shows as no hours at
 * all rather than "Closed"), open 24 hours, or a time per day. 24 hours is
 * written the way the existing rows already store it (00:00–23:59 every day).
 * A closing time before the opening time runs past midnight; the public page
 * reads it that way (components/map/hours.ts).
 */
function readStationHours(form: FormData): { ok: true; value: string } | { ok: false; message: string } {
  const mode = readString(form, 'hoursMode')
  if (mode === '' || mode === 'unknown') return { ok: true, value: '{}' }
  if (mode === '24h') {
    const day = { open: '00:00', close: '23:59', isClosed: false }
    return { ok: true, value: JSON.stringify({ is24Hours: true, ...Object.fromEntries(STATION_DAYS.map((d) => [d, day])) }) }
  }
  if (mode !== 'custom') return { ok: false, message: 'Choose how the opening hours are set.' }
  const week: Record<string, unknown> = { is24Hours: false }
  for (const day of STATION_DAYS) {
    const label = day[0]!.toUpperCase() + day.slice(1)
    if (form.get(`hours-${day}-closed`) === 'on') {
      week[day] = { open: '00:00', close: '00:00', isClosed: true }
      continue
    }
    const open = readString(form, `hours-${day}-open`)
    const close = readString(form, `hours-${day}-close`)
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/
    if (!clock.test(open) || !clock.test(close)) {
      return { ok: false, message: `${label}: enter an opening and a closing time, or tick Closed.` }
    }
    if (open === close) return { ok: false, message: `${label}: the closing time is the same as the opening time.` }
    week[day] = { open, close, isClosed: false }
  }
  if (STATION_DAYS.every((day) => (week[day] as { isClosed: boolean }).isClosed)) {
    return { ok: false, message: 'Every day is ticked Closed. Open at least one day, or set the hours to Not known.' }
  }
  return { ok: true, value: JSON.stringify(week) }
}

/** The amenity types in a stored column, in their stored order. */
function storedTypes(column: string | null | undefined): string[] {
  try {
    const list = JSON.parse(column ?? '[]') as { type?: string }[]
    return Array.isArray(list) ? list.map((entry) => entry?.type ?? '').filter(Boolean) : []
  } catch {
    return []
  }
}

/** Position in the stored list; anything not in it sorts after. */
function rank(order: string[], type: string): number {
  const index = order.indexOf(type)
  return index === -1 ? order.length : index
}

/** Stored order, Sunday first, matching the existing rows. */
const STATION_DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const

export async function saveStation(id: string | null, form: FormData): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  const name = checkText(form.get('name'), 'a name', { max: 120, required: true })
  if (!name.ok) return name

  const city = checkText(form.get('city'), 'a city', { max: 80, required: true })
  if (!city.ok) return city

  const description = checkText(form.get('description'), 'the description', { max: 2000 })
  if (!description.ok) return description

  const coords = readCoordinates(form)
  if (!coords.ok) return coords

  // Whitelisted, not trusted. The select only offers these, but the action is
  // reachable without the select, and an unknown status would render as a
  // badge that no filter can find.
  const status = readString(form, 'status') as StationStatus
  if (!STATION_STATUSES.includes(status)) return { ok: false, message: 'Choose a status from the list.' }

  // Chargers entered with a new station (the create form's Chargers section).
  // The same rules as saveConnector; an existing station's chargers are edited
  // from its page instead.
  const chargers: { type: string; maxPowerKw: number; ports: number }[] = []
  if (!id) {
    const types = form.getAll('chargerType').map(String)
    const kws = form.getAll('chargerKw').map(String)
    const portCounts = form.getAll('chargerPorts').map(String)
    for (let i = 0; i < types.length; i++) {
      const type = types[i]!.trim()
      const kwText = (kws[i] ?? '').trim()
      if (!type && !kwText) continue
      if (!CONNECTOR_TYPES.includes(type as (typeof CONNECTOR_TYPES)[number])) {
        return { ok: false, message: `Charger ${i + 1}: choose a connector type from the list.` }
      }
      const maxPowerKw = kwText === '' ? 0 : Number(kwText)
      if (!Number.isFinite(maxPowerKw) || maxPowerKw < 0 || maxPowerKw > 1000) {
        return { ok: false, message: `Charger ${i + 1}: peak power must be a number of kilowatts from 0 (not published) to 1000.` }
      }
      const portsNumber = Number((portCounts[i] ?? '').trim() || 1)
      if (!Number.isFinite(portsNumber)) return { ok: false, message: `Charger ${i + 1}: ports must be a number.` }
      const ports = Math.max(0, Math.round(portsNumber))
      if (ports > 100) return { ok: false, message: `Charger ${i + 1}: a connector cannot have more than 100 ports.` }
      chargers.push({ type, maxPowerKw, ports })
    }
  }

  const venueType = (readString(form, 'venueType') || 'other') as VenueType
  if (!VENUE_TYPES.includes(venueType)) return { ok: false, message: 'Choose a venue from the list.' }

  const website = checkWebsite(form.get('website'))
  if (!website.ok) return website

  const phone = checkPhone(form.get('phone'))
  if (!phone.ok) return phone

  const slug = readSlug(form, `${name.value}-${city.value}`)
  if (!slug) return { ok: false, message: 'Enter a URL slug using letters and numbers.' }

  const hours = readStationHours(form)
  if (!hours.ok) return hours

  // Verified is the team's own check and lasts six months. Saving other edits
  // keeps the date it already has; only switching it on or ticking "Checked
  // again today" sets a new one (lib/station-verification.ts).
  const previous = id
    ? await prisma.station.findUnique({ where: { id }, select: { isVerified: true, verifiedAt: true, verifiedBy: true, amenities: true } })
    : null

  // Ticked amenities, known types only. A note already stored on one that
  // stays ticked ("In Zeta Mall") is kept; the form has no note field.
  const previousNotes = new Map<string, string>()
  try {
    for (const entry of JSON.parse(previous?.amenities ?? '[]') as { type?: string; note?: string }[]) {
      if (entry?.type && entry.note) previousNotes.set(entry.type, entry.note)
    }
  } catch {
    // An unreadable column keeps no notes; the ticks below are still saved.
  }
  // Stored order is kept for amenities already listed; new ticks go after them.
  const tickedTypes = parseAmenities(form.getAll('amenities').map(String))
  const storedOrder = storedTypes(previous?.amenities)
  tickedTypes.sort((x, y) => rank(storedOrder, x) - rank(storedOrder, y))
  const amenities = tickedTypes.map((type) => {
    const note = previousNotes.get(type)
    return note ? { type, available: true, note } : { type, available: true }
  })
  const verification = nextVerification(
    previous,
    { on: form.get('isVerified') === 'on', renew: form.get('verifyRenew') === 'on' },
    admin.name || admin.email,
  )
  const verificationChanged =
    !previous ||
    previous.isVerified !== verification.isVerified ||
    previous.verifiedAt?.getTime() !== verification.verifiedAt?.getTime()

  /*
    No `rating` here any more. It was a hand-typed number on the form, which
    put a score on the public page that no driver had given. Ratings are now
    derived from the Review rows by the public queries, so there is nothing for
    an operator to type.
  */
  const data = {
    slug,
    name: name.value,
    description: description.value || null,
    street: readString(form, 'street'),
    area: readString(form, 'area'),
    city: city.value,
    province: readString(form, 'province'),
    country: readString(form, 'country') || 'Pakistan',
    lat: coords.lat,
    lng: coords.lng,
    network: readString(form, 'network'),
    status,
    venueType,
    ...verification,
    phone: phone.value,
    website: website.value,
    operatingHours: hours.value,
    amenities: JSON.stringify(amenities),
    // Photos are not on this form: StationPhotoManager owns photos and the
    // cover, through setStationPhotos below, so saving the details can never
    // undo a photo change made on the same page.
  }

  let createdId: string | undefined
  try {
    if (id) {
      const before = await prisma.station.findUnique({ where: { id }, select: { slug: true } })
      if (!before) return { ok: false, message: 'That station no longer exists.' }
      await prisma.station.update({ where: { id }, data })
      revalidateStationSurfaces(before.slug)
      // A renamed slug leaves the old URL cached; clear it too.
      if (before.slug !== slug) revalidateStationSurfaces(slug)
      await logAdminAction(admin, 'station.update', 'station', id, `${data.name} · ${status}`)
      if (verificationChanged) {
        await logAdminAction(admin, verification.isVerified ? 'station.verify' : 'station.unverify', 'station', id, data.name)
      }
    } else {
      // A UUID rather than Date.now(): two stations created in the same
      // millisecond (a double-submit) got the same id and the second failed.
      const newId = `stn-${randomUUID()}`
      const connectorRows = chargers.map((charger) => ({
        ...charger,
        id: `con-${randomUUID()}`,
        stationId: newId,
        availablePorts: charger.ports,
        status: 'available',
        compatibleVehicles: '[]',
      }))
      // One transaction: the station and its chargers are saved together or not at all.
      await prisma.$transaction([
        prisma.station.create({ data: { ...data, id: newId } }),
        ...connectorRows.map((row) => prisma.connector.create({ data: row })),
      ])
      createdId = newId
      revalidateStationSurfaces(slug)
      revalidatePath('/admin/connectors')
      await logAdminAction(admin, 'station.create', 'station', newId, `${data.name}, ${data.city}`)
      for (const row of connectorRows) {
        await logAdminAction(admin, 'connector.create', 'connector', row.id, `${row.type} ${row.maxPowerKw} kW at ${data.name}`)
      }
      if (verification.isVerified) await logAdminAction(admin, 'station.verify', 'station', newId, data.name)
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: `The slug "${slug}" is already used by another station.` }
    }
    if (isNotFound(error)) return { ok: false, message: 'That station no longer exists.' }
    return unexpected('saveStation', error)
  }

  revalidatePath('/admin/stations')
  return id ? { ok: true, message: 'Station saved.' } : {
        ok: true,
        message: chargers.length
          ? `Station created with ${chargers.length} ${chargers.length === 1 ? 'charger' : 'chargers'}.`
          : 'Station created. Add its chargers below.',
        id: createdId,
      }
}

/**
 * Sets a station's photographs, in order; the first is the cover.
 *
 * Accepts only photos this site serves: repository files under
 * /images/stations (any credit in src/data/stationPhotoCredits.ts) and files
 * uploaded through the portal. An uploaded file dropped from the list is
 * deleted from storage; a researched one is only unlinked, never deleted,
 * because it is a repository asset.
 */
export async function setStationPhotos(id: string, photos: string[]): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED
  if (!Array.isArray(photos) || photos.length > 12) return { ok: false, message: 'A station can have up to 12 photos.' }
  const clean = [...new Set(photos.filter((p) => typeof p === 'string'))]
  const allowed = (p: string) => (/^\/images\/stations\/[\w.-]+\.(webp|jpe?g|png)$/i.test(p) && !p.includes('..')) || isUploadUrl('stations', p)
  if (!clean.every(allowed)) return { ok: false, message: 'One of those photos is not a file this site can show.' }

  try {
    const before = await prisma.station.findUnique({ where: { id }, select: { slug: true, name: true, photos: true, coverPhoto: true } })
    if (!before) return { ok: false, message: 'That station no longer exists.' }
    await prisma.station.update({ where: { id }, data: { photos: JSON.stringify(clean), coverPhoto: clean[0] ?? null } })
    let previous: string[] = []
    try { previous = JSON.parse(before.photos) } catch { previous = [] }
    for (const old of [...previous, before.coverPhoto ?? '']) {
      if (old && !clean.includes(old) && isUploadUrl('stations', old)) await discard('stations', old)
    }
    revalidateStationSurfaces(before.slug)
    revalidatePath(`/admin/stations/${id}`)
    await logAdminAction(admin, 'station.photos', 'station', id, `${before.name} · ${clean.length} photo${clean.length === 1 ? '' : 's'}`)
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That station no longer exists.' }
    return unexpected('setStationPhotos', error)
  }
  return { ok: true, message: clean.length ? 'Photos saved.' : 'All photos removed.' }
}

/**
 * Removes a station and everything hanging off it.
 *
 * Connectors and reviews cascade in the schema. Bookmarks do not — a
 * SavedStation stores the listing id as plain text with no relation, because a
 * bookmark can point at a business as well — so they are removed in the same
 * transaction, or members would keep a saved entry that resolves to nothing.
 */
export async function deleteStation(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const station = await prisma.station.findUnique({
      where: { id },
      select: { slug: true, name: true, _count: { select: { connectors: true, reviews: true } } },
    })
    if (!station) return { ok: false, message: 'That station no longer exists.' }

    await prisma.$transaction([
      prisma.savedStation.deleteMany({ where: { listingId: { in: [id, station.slug] } } }),
      prisma.station.delete({ where: { id } }),
    ])

    revalidateStationSurfaces(station.slug)
    revalidatePath('/admin/stations')
    revalidatePath('/admin/connectors')
    revalidatePath('/admin/reviews')
    await logAdminAction(
      admin,
      'station.delete',
      'station',
      id,
      `${station.name} (with ${station._count.connectors} connectors, ${station._count.reviews} reviews)`,
    )
    return { ok: true, message: `${station.name} deleted.` }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That station no longer exists.' }
    return unexpected('deleteStation', error)
  }
}

// ─── Services ───────────────────────────────────────

const SERVICE_STATUSES = ['approved', 'pending', 'rejected'] as const
type ServiceStatus = (typeof SERVICE_STATUSES)[number]

export async function saveService(id: string | null, form: FormData): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  const name = checkText(form.get('name'), 'a name', { max: 120, required: true })
  if (!name.ok) return name

  const category = readString(form, 'category')
  if (!SERVICE_CATEGORY_KEYS.includes(category as (typeof SERVICE_CATEGORY_KEYS)[number])) {
    return { ok: false, message: 'Choose a category from the list.' }
  }

  const city = checkText(form.get('city'), 'a city', { max: 80, required: true })
  if (!city.ok) return city

  const description = checkText(form.get('description'), 'the description', { max: 2000 })
  if (!description.ok) return description

  /*
    A service may have no pin: most researched providers and dealers publish
    an address but no map location, and plugpk stores 0,0 for "not set" (it
    is never drawn on a map). Empty or 0,0 here means exactly that; anything
    else must be a real point inside Pakistan.
  */
  const rawLat = readString(form, 'lat')
  const rawLng = readString(form, 'lng')
  const noPin = (!rawLat && !rawLng) || (Number(rawLat) === 0 && Number(rawLng) === 0)
  const coords = noPin ? { ok: true as const, lat: 0, lng: 0 } : readCoordinates(form)
  if (!coords.ok) return coords

  // A phone is required unless the business publishes only an email or a site.
  const hasOtherContact = readString(form, 'email') !== '' || readString(form, 'website') !== ''
  const phone = checkPhone(form.get('phone'), { required: !hasOtherContact })
  if (!phone.ok) return phone

  const rawProfile = readString(form, 'profile')
  let profile: string | null = null
  if (rawProfile) {
    let parsed: unknown
    try {
      parsed = JSON.parse(rawProfile)
    } catch {
      return { ok: false, message: 'The research profile is not valid JSON.' }
    }
    const normalized = normalizeServiceProfile(parsed)
    if (!normalized) {
      return { ok: false, message: 'The research profile needs "verification": verified, partially-verified or unverified.' }
    }
    profile = JSON.stringify(normalized)
  }

  const rawEmail = readString(form, 'email')
  let email: string | null = null
  if (rawEmail) {
    const checked = checkEmail(rawEmail)
    if (!checked.ok) return checked
    email = checked.value
  }

  const website = checkWebsite(form.get('website'))
  if (!website.ok) return website

  const details = readServiceDetails(form)
  if (!details.ok) return { ok: false, message: details.message }

  /*
    An operator-entered service is approved unless they say otherwise.

    Before, this write left `status` to the schema default of 'pending', so a
    service added here was invisible on the public directory and sat in the
    applications queue as though a stranger had submitted it — inflating the
    badge with work the operator had just done themselves.
  */
  const rawStatus = readString(form, 'status') || 'approved'
  if (!SERVICE_STATUSES.includes(rawStatus as ServiceStatus)) {
    return { ok: false, message: 'Choose a status from the list.' }
  }
  const status = rawStatus as ServiceStatus

  const slug = readSlug(form, name.value)
  if (!slug) return { ok: false, message: 'Enter a URL slug using letters and numbers.' }

  /*
    Members → Add account → Partner, or "Add service listing" on a member's
    page, sends `ownerId`: the new service then belongs to that account, which
    manages it under Services in the partner portal (service-owner-queries.ts
    reads EVService.userId). Only on create — an existing service's owner is
    not changed from this form — as saveBusiness does for chargers.
  */
  const ownerId = id ? '' : readString(form, 'ownerId')
  let owner: { id: string; email: string } | null = null
  if (ownerId) {
    owner = await prisma.user.findUnique({ where: { id: ownerId }, select: { id: true, email: true } })
    if (!owner || owner.email.endsWith('@deleted.invalid')) {
      return { ok: false, message: 'The owner account no longer exists. Go back to Members and pick it again.' }
    }
  }

  // The same Verified switch and six months as a station; other edits keep
  // the date it already has (lib/station-verification.ts).
  const previousCheck = id
    ? await prisma.eVService.findUnique({ where: { id }, select: { isVerified: true, verifiedAt: true, verifiedBy: true } })
    : null
  const verification = nextVerification(
    previousCheck,
    { on: form.get('isVerified') === 'on', renew: form.get('verifyRenew') === 'on' },
    admin.name || admin.email,
  )
  const verificationChanged =
    !previousCheck ||
    previousCheck.isVerified !== verification.isVerified ||
    previousCheck.verifiedAt?.getTime() !== verification.verifiedAt?.getTime()

  const data = {
    slug,
    name: name.value,
    category,
    description: description.value,
    street: readString(form, 'street'),
    area: readString(form, 'area'),
    city: city.value,
    province: readString(form, 'province'),
    country: readString(form, 'country') || 'Pakistan',
    lat: coords.lat,
    lng: coords.lng,
    phone: phone.value ?? '',
    email,
    website: website.value,
    ...details.value,
    coverPhoto: readString(form, 'coverPhoto') || null,
    profile,
    // No rating: services have no review table, so a typed figure would be
    // invented. Existing values are left as they are rather than zeroed.
    ...verification,
    status,
  }

  try {
    if (id) {
      const before = await prisma.eVService.findUnique({ where: { id }, select: { category: true, slug: true } })
      if (!before) return { ok: false, message: 'That service no longer exists.' }
      await prisma.eVService.update({ where: { id }, data })
      revalidateServiceSurfaces(before.category, before.slug)
      revalidateServiceSurfaces(category, slug)
      await logAdminAction(admin, 'service.update', 'service', id, `${data.name} · ${status}`)
      if (verificationChanged) {
        await logAdminAction(admin, verification.isVerified ? 'service.verify' : 'service.unverify', 'service', id, data.name)
      }
    } else {
      const newId = `svc-${randomUUID()}`
      await prisma.eVService.create({ data: { ...data, id: newId, userId: owner?.id ?? null } })
      revalidateServiceSurfaces(category, slug)
      if (owner) {
        revalidatePath(`/admin/members/${owner.id}`)
        revalidatePath('/business/services')
      }
      await logAdminAction(
        admin,
        'service.create',
        'service',
        newId,
        `${data.name}, ${data.city} · ${status}${owner ? ` · owned by ${owner.email}` : ''}`,
      )
      if (verification.isVerified) await logAdminAction(admin, 'service.verify', 'service', newId, data.name)
    }
  } catch (error) {
    if (isUniqueViolation(error)) {
      return { ok: false, message: `The slug "${slug}" is already used by another service.` }
    }
    if (isNotFound(error)) return { ok: false, message: 'That service no longer exists.' }
    return unexpected('saveService', error)
  }

  revalidatePath('/admin/services')
  revalidatePath('/admin')
  return { ok: true, message: id ? 'Service saved.' : 'Service created.' }
}

export async function deleteService(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const service = await prisma.eVService.delete({ where: { id } })
    revalidateServiceSurfaces(service.category, service.slug)
    revalidatePath('/admin/services')
    revalidatePath('/admin')
    await logAdminAction(admin, 'service.delete', 'service', id, service.name)
    return { ok: true, message: `${service.name} deleted.` }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That service no longer exists.' }
    return unexpected('deleteService', error)
  }
}

// ─── Community ──────────────────────────────────────

export async function markCommunityPostReviewed(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const post = await prisma.communityPost.update({
      where: { id },
      data: { adminViewedAt: new Date() },
      select: { title: true },
    })
    revalidatePath('/admin/community')
    revalidatePath('/admin')
    await logAdminAction(admin, 'post.review', 'post', id, post.title)
    return { ok: true, message: 'Marked as reviewed.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That post no longer exists.' }
    return unexpected('markCommunityPostReviewed', error)
  }
}

export async function reportBusinessPhoto(
  businessId: string,
  photoUrl: string,
  reason: string,
): Promise<ActionResult> {
  const user = await getCurrentUser()
  if (!user) return { ok: false, message: 'Sign in to report a photo.' }

  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { chargers: true } })
  if (!business) return { ok: false, message: 'That listing no longer exists.' }

  let chargers: Array<{ photo?: string; portPhoto?: string }> = []
  try {
    const parsed: unknown = JSON.parse(business.chargers)
    if (Array.isArray(parsed)) chargers = parsed as Array<{ photo?: string; portPhoto?: string }>
  } catch {
    return { ok: false, message: 'That listing has invalid photo data.' }
  }

  if (!chargers.some((charger) => charger.photo === photoUrl || charger.portPhoto === photoUrl)) {
    return { ok: false, message: 'That photo is not part of this listing.' }
  }

  // One open report per member per photo, and a ceiling per hour: the phone
  // app can send this too, and the admin queue is read by a person.
  const already = await prisma.businessPhotoReport.findFirst({
    where: { businessId, photoUrl, reporterId: user.id, status: 'new' },
    select: { id: true },
  })
  if (already) return { ok: true, message: 'You have already reported this photo. Thanks.' }
  const limit = await checkLimits([{ key: `photo-report:user:${user.id}`, limit: 20, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many reports') }

  await prisma.businessPhotoReport.create({
    data: { id: randomUUID(), businessId, photoUrl, reason: reason.trim() || 'Incorrect or misleading photo', reporterId: user.id },
  })
  revalidatePath('/admin/businesses')
  revalidatePath('/admin')
  return { ok: true }
}

export async function deletePost(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    // Comments and likes cascade with the post.
    // Reports on the post, and on the replies that go with it, close with it.
    const [post] = await prisma.$transaction([
      prisma.communityPost.delete({ where: { id } }),
      settleReports({ postId: id }, 'removed'),
    ])
    // Its photos go from storage too, after the row: a failed delete must not leave a post with broken images.
    for (const url of parsePostPhotos(post.photos)) await discard('posts', url).catch(() => undefined)
    revalidateCommunitySurfaces(post.slug)
    revalidatePath('/admin/community')
    revalidatePath('/admin')
    await logAdminAction(admin, 'post.delete', 'post', id, `${post.title} — by ${post.userName}`)
    return { ok: true, message: 'Post deleted.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That post no longer exists.' }
    return unexpected('deletePost', error)
  }
}

/**
 * Removes one comment and keeps the post's count in step.
 *
 * The post carries a denormalised commentCount for the cards, so it has to
 * move with the comment or the community list starts lying. One transaction,
 * so a failure between the two cannot leave the count off by one.
 */
export async function deleteComment(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const comment = await prisma.comment.findUnique({
      where: { id },
      select: { postId: true, userName: true, content: true, post: { select: { slug: true } } },
    })
    if (!comment) return { ok: false, message: 'That comment no longer exists.' }

    await prisma.$transaction([
      prisma.comment.delete({ where: { id } }),
      prisma.communityPost.update({
        where: { id: comment.postId },
        data: { commentCount: { decrement: 1 } },
      }),
      settleReports({ targetType: 'comment', targetId: id }, 'removed'),
    ])

    revalidateCommunitySurfaces(comment.post.slug)
    revalidatePath('/admin/community')
    await logAdminAction(
      admin,
      'comment.delete',
      'comment',
      id,
      `by ${comment.userName}: ${comment.content.slice(0, 120)}`,
    )
    return { ok: true, message: 'Comment deleted.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That comment no longer exists.' }
    return unexpected('deleteComment', error)
  }
}

/**
 * Keeps a reported post or reply and closes its open reports (Admin ›
 * Community › Reports). Removing it is deletePost / deleteComment, which close
 * the reports themselves.
 */
export async function dismissCommunityReports(targetType: string, targetId: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED
  if ((targetType !== 'post' && targetType !== 'comment') || typeof targetId !== 'string' || !targetId) {
    return { ok: false, message: 'That report could not be found.' }
  }

  try {
    const result = await settleReports({ targetType, targetId }, 'dismissed')
    revalidatePath('/admin/community')
    revalidatePath('/admin')
    if (result.count === 0) return { ok: false, message: 'Those reports were already handled.' }
    await logAdminAction(
      admin,
      'report.dismiss',
      targetType,
      targetId,
      `Kept the ${targetType === 'comment' ? 'reply' : 'post'}, dismissed ${result.count} report${result.count === 1 ? '' : 's'}`,
    )
    return { ok: true, message: 'Report dismissed. The content stays up.' }
  } catch (error) {
    return unexpected('dismissCommunityReports', error)
  }
}

// ─── Reviews ────────────────────────────────────────

/**
 * Removes a driver's review of a station or business.
 *
 * Nothing to recompute afterwards: the public queries derive a listing's
 * rating and count from the Review rows themselves. Station.reviewCount and
 * Station.rating are older denormalised columns that nothing writes on review
 * creation either, so they are deliberately left alone here rather than
 * nudged into a state that only looks maintained.
 */
export async function deleteReview(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const review = await prisma.review.delete({
      where: { id },
      select: {
        userName: true,
        rating: true,
        stationId: true,
        businessId: true,
        station: { select: { slug: true, name: true } },
        business: { select: { businessName: true } },
      },
    })

    if (review.station) revalidatePath(`/station/${review.station.slug}`)
    if (review.businessId) revalidatePath(`/station/${review.businessId}`)
    revalidatePath('/map')
    revalidatePath('/business/reviews')
    revalidatePath('/admin/reviews')

    const listing = review.station?.name ?? review.business?.businessName ?? 'a listing'
    await logAdminAction(admin, 'review.delete', 'review', id, `${review.rating}★ by ${review.userName} on ${listing}`)
    return { ok: true, message: 'Review deleted.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That review no longer exists.' }
    return unexpected('deleteReview', error)
  }
}

// ─── Connectors ─────────────────────────────────────

const CONNECTOR_STATUSES: ConnectorStatus[] = ['available', 'in-use', 'offline']

/**
 * Port availability is the single most frequent write this product will take,
 * so it is its own action rather than a field buried in a station form. It
 * clamps rather than rejects: an operator correcting a count under pressure
 * should not be argued with over a typo, and "6 free of 4" is not a state
 * the product can render anyway.
 */
export async function setConnectorAvailability(
  id: string,
  availablePorts: number,
): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED
  if (!Number.isFinite(availablePorts)) return { ok: false, message: 'Enter a number of ports.' }

  try {
    const connector = await prisma.connector.findUnique({
      where: { id },
      include: { station: { select: { slug: true, name: true } } },
    })
    if (!connector) return { ok: false, message: 'That connector no longer exists.' }

    const clamped = Math.max(0, Math.min(Math.round(availablePorts), connector.ports))

    await prisma.connector.update({
      where: { id },
      data: { availablePorts: clamped },
    })

    revalidateStationSurfaces(connector.station.slug)
    revalidatePath('/admin/connectors')
    revalidatePath('/admin')
    await logAdminAction(
      admin,
      'connector.availability',
      'connector',
      id,
      `${connector.type} at ${connector.station.name}: ${connector.availablePorts} → ${clamped} of ${connector.ports} free`,
    )
    return { ok: true }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That connector no longer exists.' }
    return unexpected('setConnectorAvailability', error)
  }
}

export async function saveConnector(
  id: string | null,
  stationId: string,
  form: FormData,
): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  const type = readString(form, 'type')
  if (!CONNECTOR_TYPES.includes(type as (typeof CONNECTOR_TYPES)[number])) {
    return { ok: false, message: 'Choose a connector type from the list.' }
  }

  const status = (readString(form, 'status') || 'available') as ConnectorStatus
  if (!CONNECTOR_STATUSES.includes(status)) return { ok: false, message: 'Choose a status from the list.' }

  // 0 records a power the operator has not published; the public pages show
  // it as "not stated" rather than as a figure.
  const maxPowerKw = readNumber(form, 'maxPowerKw', Number.NaN)
  if (!Number.isFinite(maxPowerKw) || maxPowerKw < 0 || maxPowerKw > 1000) {
    return { ok: false, message: 'Peak power must be a number of kilowatts from 0 (not published) to 1000.' }
  }

  // 0 likewise: a port count nobody has published.
  const ports = Math.max(0, Math.round(readNumber(form, 'ports', 1)))
  if (ports > 100) return { ok: false, message: 'A connector cannot have more than 100 ports.' }
  // Free ports can never exceed the total, whichever order they were typed in.
  const availablePorts = Math.max(0, Math.min(Math.round(readNumber(form, 'availablePorts')), ports))

  const data = { type, maxPowerKw, ports, availablePorts, status }

  try {
    const station = await prisma.station.findUnique({
      where: { id: stationId },
      select: { slug: true, name: true },
    })
    if (!station) return { ok: false, message: 'That station no longer exists.' }

    if (id) {
      await prisma.connector.update({ where: { id }, data })
      await logAdminAction(admin, 'connector.update', 'connector', id, `${type} ${maxPowerKw} kW at ${station.name}`)
    } else {
      const newId = `con-${randomUUID()}`
      await prisma.connector.create({
        data: { ...data, id: newId, stationId, compatibleVehicles: '[]' },
      })
      await logAdminAction(admin, 'connector.create', 'connector', newId, `${type} ${maxPowerKw} kW at ${station.name}`)
    }

    revalidateStationSurfaces(station.slug)
    revalidatePath('/admin/connectors')
    revalidatePath(`/admin/stations/${stationId}`)
    revalidatePath('/admin')
    return { ok: true, message: id ? 'Connector saved.' : 'Connector added.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That connector no longer exists.' }
    return unexpected('saveConnector', error)
  }
}

export async function deleteConnector(id: string): Promise<ActionResult> {
  const admin = await actor()
  if (!admin) return DENIED

  try {
    const connector = await prisma.connector.delete({
      where: { id },
      include: { station: { select: { slug: true, id: true, name: true } } },
    })

    revalidateStationSurfaces(connector.station.slug)
    revalidatePath('/admin/connectors')
    revalidatePath(`/admin/stations/${connector.station.id}`)
    revalidatePath('/admin')
    await logAdminAction(admin, 'connector.delete', 'connector', id, `${connector.type} at ${connector.station.name}`)
    return { ok: true, message: 'Connector deleted.' }
  } catch (error) {
    if (isNotFound(error)) return { ok: false, message: 'That connector no longer exists.' }
    return unexpected('deleteConnector', error)
  }
}
