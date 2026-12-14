// src/lib/app-portal/business-pages.ts
import 'server-only'

import { AMENITY_LABEL, AMENITY_TYPES } from '@/lib/amenities'
import { BUSINESS_TYPE_OPTIONS, MAX_BUSINESS_DESCRIPTION } from '@/lib/business-types'
import { cityOptions, CONNECTOR_TYPES } from '@/lib/constants'
import { setFreePorts } from '@/lib/db/availability-actions'
import { saveMyChargers, updateMyBusiness, type DraftCharger } from '@/lib/db/business-actions'
import { MAX_CHARGERS, MOVE_REVIEW_KM } from '@/lib/db/business-listing'
import type { OwnerListing } from '@/lib/db/business-queries'
import { setChargerLiveStatus } from '@/lib/db/host-actions'
import { checkLimits, retryMessage } from '@/lib/db/rate-limit'
import { deleteChargerPhoto, uploadChargerPhoto } from '@/lib/db/upload-actions'
import { reverseGeocode } from '@/lib/geocode-actions'
import type { LiveStatus } from '@/lib/charger-status'
import { ACCEPTED_FORMATS } from '@/lib/upload-urls'

import { fileFromDataUrl, id, num, str, type Body } from './request'

/**
 * The listing's Profile and Chargers screens in the phone app
 * (lib/screens/business/sections/core/profile.dart, chargers.dart, and the
 * status board in status_board.dart), and the changes made on them.
 *
 * Reads are what business/profile/page.tsx and business/chargers/page.tsx
 * pass their editors. Every change goes through the website's own server
 * action — updateMyBusiness, saveMyChargers, uploadChargerPhoto,
 * deleteChargerPhoto, setChargerLiveStatus, setFreePorts — which checks on
 * its own that the signed-in account may do it on that listing.
 */

// ─── Reads ───────────────────────────────────────────────────────────────

/** `businessProfile`: BusinessProfileEditor's props and the lists it offers. */
export function businessProfile(listing: OwnerListing) {
  return {
    ok: true,
    business: {
      id: listing.id,
      businessName: listing.businessName,
      businessType: listing.businessType,
      description: listing.description ?? '',
      city: listing.city,
      address: listing.address ?? '',
      phone: listing.phone ?? '',
      website: listing.website ?? '',
      email: listing.email,
      status: listing.status,
      lat: listing.lat,
      lng: listing.lng,
      amenities: listing.amenities,
    },
    types: BUSINESS_TYPE_OPTIONS,
    cities: cityOptions(listing.city),
    amenities: AMENITY_TYPES.map((type) => ({ type, label: AMENITY_LABEL[type] })),
    maxDescription: MAX_BUSINESS_DESCRIPTION,
    moveReviewKm: MOVE_REVIEW_KM,
  }
}

/** `businessChargers`: ChargerManager's props. */
export function businessChargers(listing: OwnerListing) {
  return {
    ok: true,
    businessId: listing.id,
    isLive: listing.status === 'approved',
    maxChargers: MAX_CHARGERS,
    connectorTypes: CONNECTOR_TYPES,
    acceptedFormats: ACCEPTED_FORMATS,
    chargers: listing.chargers.map((charger) => ({
      id: charger.id,
      connectorType: charger.connectorType,
      maxPowerKw: charger.maxPowerKw,
      ports: charger.ports,
      photo: charger.photo,
      photoLabel: charger.photoLabel,
      photoStatus: charger.photoStatus,
      portPhoto: charger.portPhoto,
      portPhotoStatus: charger.portPhotoStatus,
    })),
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

/** Address lookups per account per hour: a person moving a pin, not a script using our geocoder. */
const LOOKUPS_PER_HOUR = 60

/** `businessProfile.address`: the street line and city at a pin (LocationPicker's reverseGeocode). */
export async function lookupAddress(userId: string, body: Body) {
  if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
    return { ok: false, message: 'Those coordinates are not a position.' }
  }
  const limit = await checkLimits([{ key: `app-geocode:user:${userId}`, limit: LOOKUPS_PER_HOUR, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many address lookups') }
  return reverseGeocode(body.lat, body.lng)
}

/** `businessProfile.save`: the profile form, as BusinessProfileEditor posts it to updateMyBusiness. */
export async function saveProfile(body: Body) {
  const fields = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Body
  const form = new FormData()
  form.set('id', id(fields.id))
  for (const [key, max] of [
    ['businessName', 200],
    ['businessType', 40],
    ['description', 2000],
    ['city', 100],
    ['address', 500],
    ['phone', 60],
    ['website', 500],
  ] as const) {
    form.set(key, str(fields[key], max))
  }
  if (typeof fields.lat === 'number') form.set('lat', String(fields.lat))
  if (typeof fields.lng === 'number') form.set('lng', String(fields.lng))
  for (const amenity of Array.isArray(fields.amenities) ? fields.amenities.slice(0, AMENITY_TYPES.length) : []) {
    form.append('amenities', str(amenity, 40))
  }
  if (fields.confirmMove === true) form.set('confirmMove', '1')
  return updateMyBusiness(form)
}

/** `businessChargers.upload`: one photo, stored straight away so it can be seen before Save. */
export async function uploadPhoto(body: Body) {
  const listing = id(body.listing)
  const file = fileFromDataUrl(str(body.file, 3_000_000), 'charger')
  if (!listing) return { ok: false, message: 'Could not tell which listing this is for.' }
  if (!file) return { ok: false, message: `That photo could not be used. Use a ${ACCEPTED_FORMATS} image up to 2 MB.` }
  const form = new FormData()
  form.set('file', file)
  return uploadChargerPhoto(listing, form)
}

/** `businessChargers.discard`: an upload replaced before Save. Refused for anything a listing uses. */
export async function discardPhoto(body: Body) {
  return deleteChargerPhoto(id(body.listing), str(body.url, 500))
}

/** `businessChargers.save`: the whole list, as ChargerManager sends it to saveMyChargers. */
export async function saveChargers(body: Body) {
  const rows = Array.isArray(body.chargers) ? body.chargers.slice(0, MAX_CHARGERS + 1) : []
  // Only the fields a charger row has, each as the type saveMyChargers
  // expects; cleanChargers there checks every value against the listing.
  const chargers = rows.map((raw) => {
    const row = (raw && typeof raw === 'object' ? raw : {}) as Body
    return {
      ...(row.id ? { id: str(row.id, 40) } : {}),
      connectorType: str(row.connectorType, 40),
      maxPowerKw: num(row.maxPowerKw),
      ports: num(row.ports),
      ...(row.photo ? { photo: str(row.photo, 500) } : {}),
      ...(row.photoLabel ? { photoLabel: str(row.photoLabel, 20) } : {}),
      ...(row.photoStatus ? { photoStatus: str(row.photoStatus, 30) } : {}),
      ...(row.portPhoto ? { portPhoto: str(row.portPhoto, 500) } : {}),
      ...(row.portPhotoStatus ? { portPhotoStatus: str(row.portPhotoStatus, 30) } : {}),
    } as DraftCharger
  })
  return saveMyChargers(id(body.listing), chargers)
}

/** `businessDashboard.status`: what one charger is doing now (ChargerStatusBoard). */
export async function setStatus(body: Body) {
  return setChargerLiveStatus(id(body.listing), str(body.charger, 60), str(body.status, 30) as LiveStatus)
}

/** `businessDashboard.freePorts`: how many ports are free on an Available charger. */
export async function setFree(body: Body) {
  const free = typeof body.free === 'number' && Number.isInteger(body.free) ? body.free : -1
  return setFreePorts(id(body.listing), str(body.charger, 60), free)
}
