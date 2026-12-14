// src/lib/app-portal/business-signup.ts
import 'server-only'

import { cityOptions, CONNECTOR_TYPES, SERVICE_CATEGORY_KEYS, SERVICE_CATEGORY_META } from '@/lib/constants'
import { karachiNow } from '@/lib/charger-host'
import { registerBusiness, saveMyChargers, type DraftCharger } from '@/lib/db/business-actions'
import type { OwnerPortal } from '@/lib/db/business-queries'
import { getApplication } from '@/lib/db/listing-application-queries'
import { saveListingIdentity, submitListingPayment, uploadListingDocument } from '@/lib/db/listing-application-actions'
import { getListingFee, getPaymentAccounts, isListingFeeRequired } from '@/lib/db/listing-fee'
import { requestMeeting } from '@/lib/db/meeting-actions'
import { getPartners, getPlatformStats, getServiceCategoryCounts } from '@/lib/db/queries'
import { checkLimits, clientFingerprint, retryMessage } from '@/lib/db/rate-limit'
import { applyToListService } from '@/lib/db/service-application-actions'
import type { ServicePortal } from '@/lib/db/service-owner-queries'
import { updateMyService } from '@/lib/db/service-owner-actions'
import { deleteChargerPhoto, uploadChargerPhoto } from '@/lib/db/upload-actions'
import { PARTNER_FAQS } from '@/lib/faqs'
import { reverseGeocode } from '@/lib/geocode-actions'
import {
  applicationProgress,
  formatPkr,
  idTypeFor,
  licenceKindLabel,
  maskCnic,
  PAYMENT_METHOD_LABEL,
  type DocumentKind,
} from '@/lib/listing-application'
import { hoursMode, WEEK_DAY_LABEL, WEEK_DAYS } from '@/lib/service-hours'

import { fileFromDataUrl, id, num, str, type Body } from './request'

/**
 * Becoming a partner in the phone app: Partner Up (partners_screen.dart), the
 * "List your charger" steps (forms/charger*.dart), "List your EV service"
 * (forms/service.dart), the meeting request and location lookup they share,
 * and afterwards the listing's Verification (manage/application.dart) and a
 * service's Profile (manage/service_profile.dart).
 *
 * Reads are what /partners, /business/signup, /services/list,
 * /business/application and /business/services/profile show. Every change is
 * the website's own server action: registerBusiness, uploadChargerPhoto,
 * saveMyChargers, saveListingIdentity, uploadListingDocument,
 * submitListingPayment, applyToListService, updateMyService, requestMeeting.
 *
 * The two sign-up forms answer signed out too (signedIn: false and what is
 * needed), because the app shows its own sign-in from there.
 */

type User = OwnerPortal['user'] | null

// ─── Partner Up (/partners) ──────────────────────────────────────────────

export async function partnerUp() {
  const [partners, platform] = await Promise.all([getPartners(), getPlatformStats()])
  const cities = new Set(partners.map((partner) => partner.city))
  const ports = partners.reduce((total, partner) => total + partner.portCount, 0)
  const countsByType = partners.reduce<Record<string, number>>((counts, partner) => {
    counts[partner.type] = (counts[partner.type] ?? 0) + 1
    return counts
  }, {})
  return {
    ok: true,
    stats: { listings: platform.stations, cities: platform.cities, partners: partners.length },
    countsByType,
    directory: {
      listings: partners.length,
      cities: cities.size,
      ports,
      homes: partners.filter((partner) => partner.type === 'home').length,
    },
    partners: partners.map((partner) => ({
      id: partner.id,
      name: partner.name,
      city: partner.city,
      address: partner.address,
      type: partner.type,
      description: partner.description,
      photo: partner.photo,
      maxPowerKw: partner.maxPowerKw,
      chargerCount: partner.chargerCount,
      portCount: partner.portCount,
      reviewCount: partner.reviewCount,
      rating: partner.rating,
      // Whether to show the icons; the numbers themselves are on the listing.
      hasPhone: Boolean(partner.phone),
      hasWebsite: Boolean(partner.website),
      connectorTypes: partner.connectorTypes,
      joinedAt: partner.joinedAt,
    })),
    faqs: PARTNER_FAQS.map((faq) => ({ question: faq.question, answer: faq.answer })),
  }
}

// ─── List your charger (/business/signup) ────────────────────────────────

/** The listing fee and where to pay it, as BusinessSignUpForm takes them. */
function feeTerms() {
  const fee = getListingFee()
  return {
    fee,
    feeLabel: formatPkr(fee),
    accounts: getPaymentAccounts().map((account) => ({ ...account, label: PAYMENT_METHOD_LABEL[account.method] })),
  }
}

export function partnerCharger(user: User) {
  if (!user) {
    const fee = getListingFee()
    // whatYouNeed() on /business/signup, with its icons named for the app.
    return {
      ok: true,
      signedIn: false,
      needs: [
        { icon: 'shield', title: 'Proof of who you are', body: 'The owner’s CNIC number and a phone number the review team can call.' },
        { icon: 'camera', title: 'A photo of each charger', body: 'One clear picture per charger, and a close-up of the connector if you can.' },
        { icon: 'wallet', title: `The ${formatPkr(fee)} listing fee`, body: 'Paid by bank transfer, JazzCash or Easypaisa, with the receipt to hand.' },
        { icon: 'check', title: 'A person checks it', body: 'Nothing goes on the map until the payment, details and photos are reviewed.' },
      ],
    }
  }
  return {
    ok: true,
    signedIn: true,
    // The website's form starts with no phone too: the listing's number is asked for, not assumed.
    account: { name: user.name, email: user.email, phone: '' },
    cities: cityOptions(),
    connectors: CONNECTOR_TYPES,
    today: karachiNow().date,
    ...feeTerms(),
  }
}

// ─── List your EV service (/services/list) ───────────────────────────────

export async function partnerService(user: User) {
  const counts = await getServiceCategoryCounts()
  const listed = Object.values(counts).reduce((sum, n) => sum + n, 0)
  if (!user) {
    return {
      ok: true,
      signedIn: false,
      listed,
      needs: [
        { icon: 'wrench', title: 'What you do', body: 'Your category, a sentence or two about your services, and prices if you publish them.' },
        { icon: 'pin', title: 'Where you are', body: 'Your city and a map pin drivers can navigate to — easiest standing at your premises.' },
        { icon: 'clock', title: 'When you are open', body: 'Your opening hours, and a phone number or email we can reach you on.' },
        { icon: 'check', title: 'A person checks it', body: 'Nothing is published until our team has confirmed the details. Listing is free.' },
      ],
    }
  }
  return {
    ok: true,
    signedIn: true,
    listed,
    applicant: { name: user.name, email: user.email },
    categories: SERVICE_CATEGORY_KEYS.map((key) => ({
      key,
      label: SERVICE_CATEGORY_META[key].label,
      description: SERVICE_CATEGORY_META[key].description,
      icon: SERVICE_CATEGORY_META[key].icon,
    })),
    cities: cityOptions(),
  }
}

// ─── Verification (/business/application) ────────────────────────────────

export async function businessApplication(portal: OwnerPortal) {
  const { listing } = portal
  const application = await getApplication(listing.id)
  const lead = { id: listing.id, name: listing.businessName }
  if (!application) return { ok: true, listing: lead, application: null }
  const payment = application.paymentRecords[0] ?? null
  return {
    ok: true,
    listing: lead,
    application: {
      // As /business/application: with no payment account set, the fee is not asked for.
      progress: applicationProgress(application, listing.businessType, isListingFeeRequired()),
      idType: idTypeFor(listing.businessType),
      identitySummary:
        application.idType === 'cnic' && application.idNumber
          ? `CNIC ${maskCnic(application.idNumber)}`
          : application.idType === 'licence' && application.idNumber
            ? `${licenceKindLabel(application.idDetail)} · ${application.idNumber}`
            : null,
      listingStatus: listing.status,
      onFile: application.documents,
      today: karachiNow().date,
      ...feeTerms(),
      feeText: formatPkr(getListingFee()),
      methodLabels: PAYMENT_METHOD_LABEL,
      payment: payment ? { amount: payment.amount, method: payment.method, reference: payment.reference, paidOn: payment.paidOn } : null,
    },
  }
}

// ─── Service profile (/business/services/profile) ────────────────────────

export function businessServiceProfile(portal: ServicePortal) {
  const { service } = portal
  return {
    ok: true,
    service,
    hoursMode: hoursMode(service.operatingHours ?? undefined),
    days: WEEK_DAYS.map((key) => ({ key, label: WEEK_DAY_LABEL[key] })),
    categories: SERVICE_CATEGORY_KEYS.map((key) => ({ key, label: SERVICE_CATEGORY_META[key].label, icon: SERVICE_CATEGORY_META[key].icon })),
    cities: cityOptions(service.city),
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

const obj = (value: unknown): Body => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Body) : {})

/** A receipt or scan as a data URL: an image or a PDF, up to 4 MB (DOCUMENT_MAX_BYTES). */
function documentFromDataUrl(dataUrl: string, name: string): File | null {
  const match = /^data:(image\/(?:jpeg|png|webp|gif|avif|tiff)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return null
  const bytes = Buffer.from(match[2]!, 'base64')
  if (bytes.length === 0 || bytes.length > 4 * 1024 * 1024) return null
  return new File([bytes], name || 'document', { type: match[1] })
}

function chargerRows(value: unknown, withPhotos: boolean): DraftCharger[] {
  return (Array.isArray(value) ? value.slice(0, 21) : []).map((raw) => {
    const row = obj(raw)
    return {
      connectorType: str(row.connectorType, 40),
      maxPowerKw: num(row.maxPowerKw),
      ports: num(row.ports),
      ...(withPhotos && row.photo ? { photo: str(row.photo, 500), photoLabel: 'charger' as const } : {}),
      ...(withPhotos && row.portPhoto ? { portPhoto: str(row.portPhoto, 500) } : {}),
    }
  })
}

/** Lookups per IP per hour when signed out: the sign-up form's "Use my current location". */
const LOOKUPS_PER_HOUR = 60

async function lookup(body: Body, userId: string | null) {
  if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
    return { ok: false, message: 'Those coordinates are not a position.' }
  }
  const key = userId ? `app-geocode:user:${userId}` : `app-geocode:ip:${clientFingerprint()}`
  const limit = await checkLimits([{ key, limit: LOOKUPS_PER_HOUR, windowSeconds: 60 * 60 }])
  if (!limit.allowed) return { ok: false, message: retryMessage(limit.retryAfterSeconds, 'Too many address lookups') }
  return reverseGeocode(body.lat, body.lng)
}

/** The service forms' fields into the FormData applyToListService / updateMyService read. */
function serviceForm(fields: Body): FormData {
  const form = new FormData()
  for (const [key, max] of [
    ['id', 100],
    ['name', 120],
    ['category', 40],
    ['description', 1000],
    ['pricing', 600],
    ['yearEstablished', 4],
    ['brands', 300],
    ['contactName', 120],
    ['contactRole', 80],
    ['phone', 40],
    ['whatsapp', 40],
    ['email', 254],
    ['website', 300],
    ['socialUrl', 300],
    ['city', 80],
    ['area', 120],
    ['street', 200],
    ['lat', 20],
    ['lng', 20],
    ['hoursMode', 10],
  ] as const) {
    const value = fields[key]
    if (value !== undefined && value !== null) form.set(key, typeof value === 'number' ? String(value) : str(value, max))
  }
  for (const day of WEEK_DAYS) {
    if (fields[`${day}Open`] !== undefined) form.set(`${day}Open`, str(fields[`${day}Open`], 5))
    if (fields[`${day}Close`] !== undefined) form.set(`${day}Close`, str(fields[`${day}Close`], 5))
    // The app sends booleans; the website's checkbox posts "on".
    if (fields[`${day}Closed`] === true) form.set(`${day}Closed`, 'on')
  }
  if (fields.agree === true) form.set('agree', 'on')
  if (fields.confirmReview === '1' || fields.confirmReview === true) form.set('confirmReview', '1')
  return form
}

/** Changes that work signed out: the meeting request and the location lookup. */
export const PUBLIC_ACTIONS: Record<string, (body: Body, userId: string | null) => Promise<unknown>> = {
  'partnerLocation.lookup': (body, userId) => lookup(body, userId),
  'partnerMeeting.request': (body) => {
    const fields = obj(body.fields)
    const form = new FormData()
    for (const [key, max] of [
      ['name', 120],
      ['company', 160],
      ['email', 254],
      ['phone', 40],
      ['preferredDate', 20],
      ['preferredTime', 20],
      ['note', 2_000],
    ] as const) {
      form.set(key, str(fields[key], max))
    }
    return requestMeeting(form)
  },
}

export const SIGNUP_ACTIONS: Record<string, (body: Body, userId: string) => Promise<unknown>> = {
  'partnerCharger.register': (body) => {
    const fields = obj(body.fields)
    return registerBusiness({
      phone: str(fields.phone, 40),
      businessName: str(fields.businessName, 120),
      businessType: str(fields.businessType, 40),
      city: str(fields.city, 80),
      address: str(fields.address, 300),
      website: str(fields.website, 300),
      lat: typeof fields.lat === 'number' ? fields.lat : null,
      lng: typeof fields.lng === 'number' ? fields.lng : null,
      chargers: chargerRows(body.chargers, false),
      businessId: id(body.businessId) || undefined,
    })
  },
  'partnerCharger.photo': async (body) => {
    const businessId = id(body.businessId)
    const file = fileFromDataUrl(str(body.file, 3_000_000), 'charger')
    if (!businessId || !file) return { ok: false, message: 'That photo could not be used. Use a JPEG, PNG or WebP image up to 2 MB.' }
    const form = new FormData()
    form.set('file', file)
    return uploadChargerPhoto(businessId, form)
  },
  'partnerCharger.unphoto': (body) => deleteChargerPhoto(id(body.businessId), str(body.url, 500)),
  'partnerCharger.chargers': (body) => saveMyChargers(id(body.businessId), chargerRows(body.chargers, true)),
  'partnerCharger.identity': (body) => saveListingIdentity(id(body.businessId), { idNumber: str(body.idNumber, 30) }),
  'partnerCharger.document': (body) => uploadDocument(id(body.businessId), body),
  'partnerCharger.payment': (body) => payment(id(body.businessId), body),
  'partnerService.apply': (body) => applyToListService(serviceForm(obj(body.fields))),
  'application.identity': (body) => saveListingIdentity(id(body.listing), { idNumber: str(obj(body.fields).idNumber, 30) }),
  'application.upload': (body) => uploadDocument(id(body.listing), body),
  'application.payment': (body) => payment(id(body.listing), obj(body.fields)),
  'serviceProfile.save': (body) => updateMyService(serviceForm(obj(body.fields))),
  'serviceProfile.address': (body, userId) => lookup(body, userId),
}

async function uploadDocument(businessId: string, body: Body) {
  const file = documentFromDataUrl(str(body.file, 6_000_000), str(body.name, 100))
  if (!file) return { ok: false, message: 'That file could not be used. Use an image or a PDF up to 4 MB.' }
  const form = new FormData()
  form.set('file', file)
  return uploadListingDocument(businessId, str(body.kind, 30) as DocumentKind, form)
}

function payment(businessId: string, fields: Body) {
  return submitListingPayment(businessId, {
    method: str(fields.method, 20),
    payerName: str(fields.payerName, 120),
    reference: str(fields.reference, 60),
    paidOn: str(fields.paidOn, 10),
  })
}
