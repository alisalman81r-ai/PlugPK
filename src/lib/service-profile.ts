// src/lib/service-profile.ts
//
// The researched provider profile on an EVService row (the `profile` column):
// parsing, labels and the filters the directory offers over it.
//
// The column is JSON typed by people in the admin as well as written by
// scripts/build-ev-providers.mjs, so parsing is defensive: unknown keys are
// dropped, wrong types fall back to empty, and a row whose profile cannot be
// read simply has none rather than breaking the page.

import type { EVService, ServiceProfile, ServiceVerification } from '@/lib/types'

const VERIFICATIONS: ServiceVerification[] = ['verified', 'partially-verified', 'unverified']

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '').map((x) => x.trim()) : []
const numbers = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0) : []
const flag = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null)
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const httpUrl = (v: unknown): string | null => {
  const s = text(v)
  if (!s) return null
  try {
    const url = new URL(s)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

/** Reads a profile from an already-parsed value. Null when it is not a usable profile. */
export function normalizeServiceProfile(value: unknown): ServiceProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  const verification = VERIFICATIONS.includes(v.verification as ServiceVerification)
    ? (v.verification as ServiceVerification)
    : null
  if (!verification) return null
  const sources = Array.isArray(v.sources)
    ? v.sources
        .map((s) => {
          if (!s || typeof s !== 'object') return null
          const o = s as Record<string, unknown>
          const url = httpUrl(o.url)
          return url ? { label: text(o.label) ?? new URL(url).hostname, url } : null
        })
        .filter((s): s is { label: string; url: string } => s !== null)
    : []
  return {
    verification,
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
    notes: text(v.notes),
    sources,
    researchedOn: text(v.researchedOn) ?? '',
    logo: readLogo(v.logo),
  }
}

/**
 * Only a file under /images/ on this site: a logo is never hotlinked from the
 * business's server, and an admin-typed URL cannot point anywhere else.
 */
function readLogo(v: unknown): ServiceProfile['logo'] {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const src = text(o.src)
  if (!src || !/^\/images\/[\w/.-]+\.(png|webp|jpe?g)$/i.test(src) || src.includes('..')) return null
  return { src, background: o.background === 'dark' ? 'dark' : 'light', source: text(o.source) ?? '' }
}

/** Reads the profile column. Undefined when empty or unreadable. */
export function parseServiceProfile(raw: string | null | undefined): ServiceProfile | undefined {
  if (!raw) return undefined
  try {
    return normalizeServiceProfile(JSON.parse(raw)) ?? undefined
  } catch {
    return undefined
  }
}

/* ── Labels ─────────────────────────────────────────────────────────── */

export const VERIFICATION_META: Record<ServiceVerification, { label: string; title: string }> = {
  verified: {
    label: 'Verified',
    title: 'Address, contact and EV offering confirmed on the provider’s own website',
  },
  'partially-verified': {
    label: 'Partly verified',
    title: 'EV offering and a contact confirmed on the provider’s own website; some details (such as the address) could not be',
  },
  unverified: {
    label: 'Unverified',
    title: 'Not yet confirmed from an official source',
  },
}

export const PROVIDER_TYPE_LABEL: Record<string, string> = {
  manufacturer: 'Manufacturer',
  importer: 'Importer',
  distributor: 'Distributor',
  supplier: 'Charger supplier',
  retailer: 'Retailer',
  installer: 'Installation',
  maintenance: 'Maintenance',
  'portable-chargers': 'Portable chargers',
  'dealership-home-charger': 'Dealer home charger',
  towing: 'Towing',
  flatbed: 'Flatbed towing',
  'mobile-charging': 'Mobile charging',
  'battery-support': 'Battery support',
  'ev-repair': 'EV repair',
  'general-rsa': 'General roadside assistance',
  'car-carrier': 'Car carrier (intercity)',
  'brand-rsa': 'Brand roadside service',
  'mobile-service-van': 'Mobile service van',
}

export const providerTypeLabel = (key: string) => PROVIDER_TYPE_LABEL[key] ?? key

/** "7–22 kW" or "7 kW". Empty when no rating is stated. */
export function powerRange(kw: number[]): string {
  if (!kw.length) return ''
  const min = Math.min(...kw)
  const max = Math.max(...kw)
  return min === max ? `${min} kW` : `${min}–${max} kW`
}

/* ── Directory filters ─────────────────────────────────────────────── */

export type PowerBand = 'all' | 'upto-7' | '7-22' | 'over-22'

export interface ProfileFilters {
  province: string
  providerType: string
  chargerType: string
  power: PowerBand
  install: 'all' | 'home' | 'commercial'
  evCompatible: boolean
  open247: boolean
}

export const EMPTY_PROFILE_FILTERS: ProfileFilters = {
  province: 'all',
  providerType: 'all',
  chargerType: 'all',
  power: 'all',
  install: 'all',
  evCompatible: false,
  open247: false,
}

export const isProfileFilterActive = (f: ProfileFilters) =>
  f.province !== 'all' ||
  f.providerType !== 'all' ||
  f.chargerType !== 'all' ||
  f.power !== 'all' ||
  f.install !== 'all' ||
  f.evCompatible ||
  f.open247

const inBand = (kw: number, band: PowerBand) =>
  band === 'upto-7' ? kw <= 7.4 : band === '7-22' ? kw >= 7 && kw <= 22 : band === 'over-22' ? kw > 22 : true

/**
 * Whether a service passes the extra filters. A filter that asks for a fact
 * the listing does not state excludes it: "home installation" shows only the
 * providers that say they install at homes.
 */
export function matchesProfileFilters(service: EVService, f: ProfileFilters): boolean {
  if (!isProfileFilterActive(f)) return true
  if (f.province !== 'all' && service.address.province !== f.province) return false
  const p = service.profile
  // A listing without a profile can only pass the province filter, which it has.
  if (!p) return isProfileFilterActive({ ...f, province: 'all' }) === false
  if (f.providerType !== 'all' && !p.providerTypes.includes(f.providerType)) return false
  if (f.chargerType !== 'all' && !p.chargerTypes.includes(f.chargerType)) return false
  if (f.power !== 'all' && !p.powerKw.some((kw) => inBand(kw, f.power))) return false
  if (f.install === 'home' && p.homeInstall !== true) return false
  if (f.install === 'commercial' && p.commercialInstall !== true) return false
  if (f.evCompatible && p.evCompatible !== 'confirmed') return false
  if (f.open247 && p.is247 !== true) return false
  return true
}

/**
 * The words a search box matches for a profile: brands, models, provider
 * types, connectors and coverage, so "ABB", "CCS2" or "flatbed" find providers.
 */
export function profileSearchText(p: ServiceProfile | undefined): string {
  if (!p) return ''
  return [
    ...p.chargerBrands,
    ...p.chargerModels,
    ...p.providerTypes.map(providerTypeLabel),
    ...p.chargerTypes,
    ...p.connectors,
    ...p.coverageCities,
  ].join(' ')
}

/** City filter: the listing's city, or a city (or "Nationwide") it says it covers. */
export function servesCity(service: EVService, city: string): boolean {
  if (city === 'all' || service.address.city === city) return true
  const cover = service.profile?.coverageCities ?? []
  return cover.includes(city) || cover.includes('Nationwide')
}
