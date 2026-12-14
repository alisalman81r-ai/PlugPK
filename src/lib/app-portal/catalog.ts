// src/lib/app-portal/catalog.ts
import 'server-only'

import { createHash } from 'node:crypto'

import { stationPhotoCredits as CREDITS } from '@/data/stationPhotoCredits'
import { prisma } from '@/lib/db/client'

/**
 * The catalogue the phone app ships with (assets/data/plug_data.json): stations,
 * cars, services and station photo credits, read live from the database.
 *
 * The app's own build script (PlugPK-mobile_app tools/build_app_data.mjs) makes
 * that file from data/db-export, so a station added, a price changed or a
 * service approved on the website reached the app only with a new release.
 * This returns the same four lists, field for field, so the app can replace
 * its bundled copy without a release. Keep the mapping in step with that
 * script: a field renamed here is a field the app stops reading.
 *
 * Posts and clubs are not repeated here: /api/app/feed already serves them live.
 */

const json = <T>(value: string | null | undefined, fallback: T): T => {
  try {
    return value ? (JSON.parse(value) as T) : fallback
  } catch {
    return fallback
  }
}
// "/images/x.jpg" -> "x.jpg": the app adds its own base.
const img = (path: string | null | undefined) => (path ? path.replace(/^\/images\//, '') : null)
const num = (v: unknown) => (v == null || Number.isNaN(Number(v)) ? null : Number(v))

/* ── Service profile, as src/lib/service-profile.ts and the app script read it ── */
const VERIFICATIONS = ['verified', 'partially-verified', 'unverified']
const strings = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : []
const numbers = (v: unknown) =>
  Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0) : []
const flag = (v: unknown) => (typeof v === 'boolean' ? v : null)
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const httpUrl = (v: unknown) => {
  const s = text(v)
  if (!s) return null
  try {
    const url = new URL(s)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}
function readLogo(v: unknown) {
  if (!v || typeof v !== 'object') return null
  const logo = v as { src?: unknown; background?: unknown }
  const src = text(logo.src)
  if (!src || !/^\/images\/[\w/.-]+\.(png|webp|jpe?g)$/i.test(src) || src.includes('..')) return null
  return { src: img(src), background: logo.background === 'dark' ? 'dark' : 'light' }
}
function profileOf(raw: string | null) {
  const v = json<Record<string, unknown> | null>(raw, null)
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  if (!VERIFICATIONS.includes(v.verification as string)) return null
  return {
    verification: v.verification,
    providerTypes: strings(v.providerTypes),
    chargerTypes: strings(v.chargerTypes),
    powerKw: numbers(v.powerKw),
    connectors: strings(v.connectors),
    chargerBrands: strings(v.chargerBrands),
    chargerModels: strings(v.chargerModels),
    homeInstall: flag(v.homeInstall),
    commercialInstall: flag(v.commercialInstall),
    is247: flag(v.is247),
    evCompatible: v.evCompatible === 'confirmed' || v.evCompatible === 'needs-confirmation' ? v.evCompatible : null,
    coverageCities: strings(v.coverageCities),
    otherPhones: strings(v.otherPhones),
    facebook: httpUrl(v.facebook),
    instagram: httpUrl(v.instagram),
    linkedin: httpUrl(v.linkedin),
    warranty: text(v.warranty),
    // Research notes and source links stay in the admin, as on the website's
    // service pages (toPublicService). Sent empty so older app builds still parse.
    notes: null,
    sources: [],
    researchedOn: text(v.researchedOn) ?? '',
    logo: readLogo(v.logo),
  }
}

export interface AppCatalog {
  /** Changes whenever any of the lists does; the app compares it to skip a download. */
  version: string
  builtAt: string
  stations: unknown[]
  cars: unknown[]
  services: unknown[]
  stationPhotoCredits: Record<string, { source: string; page: string }>
}

export async function buildAppCatalog(): Promise<AppCatalog> {
  const [stationRows, connectorRows, reviewRows, carRows, serviceRows] = await Promise.all([
    prisma.station.findMany({ orderBy: { id: 'asc' } }),
    prisma.connector.findMany({ orderBy: { id: 'asc' } }),
    prisma.review.findMany({ where: { stationId: { not: null } }, orderBy: { date: 'asc' } }),
    prisma.car.findMany({ orderBy: { slug: 'asc' } }),
    prisma.eVService.findMany({ where: { status: 'approved' }, orderBy: { id: 'asc' } }),
  ])

  const connectorsBy = new Map<string, typeof connectorRows>()
  for (const c of connectorRows) connectorsBy.set(c.stationId, [...(connectorsBy.get(c.stationId) ?? []), c])
  const reviewsBy = new Map<string, typeof reviewRows>()
  for (const r of reviewRows) if (r.stationId) reviewsBy.set(r.stationId, [...(reviewsBy.get(r.stationId) ?? []), r])

  const stations = stationRows.map((s) => {
    const own = reviewsBy.get(s.id) ?? []
    const rating = own.length ? own.reduce((sum, r) => sum + r.rating, 0) / own.length : null
    return {
      id: s.id,
      slug: s.slug,
      name: s.name,
      // As withoutResearchNotes (src/lib/db/queries.ts): a listed station's
      // description and amenity notes say where it was found, so they stay out;
      // a partner's own description is theirs and is kept.
      description: s.businessId ? s.description : null,
      street: s.street,
      area: s.area,
      city: s.city,
      lat: s.lat,
      lng: s.lng,
      amenities: json<unknown[]>(s.amenities, [])
        .filter((a): a is { type: string; available?: unknown } => !!a && typeof (a as { type?: unknown }).type === 'string')
        .map((a) => ({ type: a.type, available: a.available === true })),
      hours: json(s.operatingHours, null),
      photos: json<string[]>(s.photos, []).map(img),
      network: s.network,
      phone: s.phone,
      venueType: s.venueType,
      status: s.status,
      rating: rating && Math.round(rating * 10) / 10,
      connectors: (connectorsBy.get(s.id) ?? []).map((c) => ({
        id: c.id,
        type: c.type,
        kw: c.maxPowerKw,
        ports: c.ports,
        cars: json(c.compatibleVehicles, []),
      })),
      reviews: own.map((r) => ({
        id: r.id,
        name: r.userName,
        car: r.userVehicle,
        rating: r.rating,
        text: r.comment,
        date: r.date,
        helpful: r.helpfulCount,
      })),
    }
  })

  const cars = carRows.map((c) => {
    const car: Record<string, unknown> = {
      slug: c.slug,
      brand: c.brand,
      model: c.model,
      name: c.fullName,
      category: c.category,
      variant: c.variant,
      year: c.modelYear,
      priceMin: num(c.priceMin),
      priceMax: num(c.priceMax),
      price: c.priceDisplay,
      battery: num(c.batteryCapacity),
      range: num(c.range),
      rangeStd: c.rangeStandard,
      eRange: num(c.electricRange),
      power: num(c.motorPowerKw),
      accel: num(c.acceleration),
      topSpeed: num(c.topSpeed),
      torque: num(c.torque),
      seats: num(c.seats),
      dc: num(c.dcCharging),
      ac: num(c.acCharging),
      connectors: c.connectors,
      body: c.bodyType,
      drive: c.driveType,
      dcMin: num(c.dcChargingMinutes),
      acHours: num(c.acChargingHours),
      length: num(c.lengthMm),
      width: num(c.widthMm),
      height: num(c.heightMm),
      wheelbase: num(c.wheelbaseMm),
      clearance: num(c.groundClearanceMm),
      boot: num(c.bootCapacityL),
      weight: num(c.kerbWeightKg),
      availability: c.availability,
      distributor: c.distributor,
      warranty: c.warranty,
      image: img(c.image),
    }
    // Running-cost inputs, only when stated (as the app script does).
    const extra = {
      kwh100: num(c.consumption),
      kwh100Max: num(c.consumptionMax),
      l100: num(c.fuelConsumption),
      l100Max: num(c.fuelConsumptionMax),
      engineCc: num(c.engineCapacity),
      motorKw: num(c.motorPowerKw),
    }
    for (const [k, v] of Object.entries(extra)) if (v != null) car[k] = v
    return car
  })

  const services = serviceRows.map((s) => {
    const svc: Record<string, unknown> = {
      id: s.id,
      slug: s.slug,
      name: s.name,
      category: s.category,
      description: s.description,
      street: s.street,
      area: s.area,
      city: s.city,
      phone: s.phone,
      email: s.email,
      hours: json(s.operatingHours, null),
      photo: img(s.coverPhoto),
      verified: s.isVerified === true,
    }
    const profile = profileOf(s.profile)
    if (profile) {
      Object.assign(svc, {
        province: s.province || null,
        website: httpUrl(s.website),
        socialUrl: httpUrl(s.socialUrl),
        whatsapp: text(s.whatsapp),
        brands: text(s.brands),
        // A real pin only: researched providers without an address sit at 0,0.
        lat: s.lat && s.lng ? s.lat : null,
        lng: s.lat && s.lng ? s.lng : null,
        profile,
      })
    }
    return svc
  })

  // "/images/stations/x.webp": { source, page } -> "stations/x.webp": { source, page }
  const stationPhotoCredits: AppCatalog['stationPhotoCredits'] = {}
  for (const [path, credit] of Object.entries(CREDITS)) {
    const key = img(path)
    if (key) stationPhotoCredits[key] = { source: credit.source, page: credit.page }
  }

  const lists = { stations, cars, services, stationPhotoCredits }
  const version = createHash('sha256').update(JSON.stringify(lists)).digest('hex').slice(0, 16)
  return { version, builtAt: new Date().toISOString(), ...lists }
}
