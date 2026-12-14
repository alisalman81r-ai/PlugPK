// scripts/import-dealers.ts
//
// Loads the researched dealer list into the services directory.
//
//   npx tsx scripts/import-dealers.ts            apply
//   npx tsx scripts/import-dealers.ts --dry-run  show what would change
//
// ── How the dealers reach production ─────────────────────────────────
//
// Not by running this script there. The same rows ship as a data migration,
// prisma/migrations/20261105150000_real_dealerships, which the production build
// applies automatically (scripts/deploy-migrate.mjs), and data/db-export/
// carries them for a fresh setup. This script is for loading the researched
// list into a local database. If data/dealers.json changes, ship the change as
// a new migration the same way; add or edit single dealers in /admin/services.
//
// ── Where the data comes from ─────────────────────────────────────────
//
// data/dealers.json, compiled from each brand's OWN Pakistani dealer list (or
// the dealership's own site). Every entry carries the URL it was read from and
// the date it was checked. Aggregators and other car sites are not sources.
// A field the source did not state is null — never filled in. In particular a
// dealer has a map pin only where the source published one; otherwise its
// coordinates stay 0,0 ("not set") and "Get directions" searches its address.
//
// ── What it writes ────────────────────────────────────────────────────
//
// One EVService row per dealer, category `dealership`, status `approved`, the
// brands it sells in `brands` ("Haval, GWM"). Rows are keyed by a stable id
// derived from the dealer, so re-running updates them instead of duplicating.
// It also removes the two sample dealerships the original seed invented
// (svc-001, svc-002: example.pk websites, made-up phone numbers).

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PrismaClient } from '@prisma/client'

interface DealerEntry {
  brands: string[]
  name: string
  type: string | null
  address: string | null
  area: string | null
  city: string
  province: string | null
  phone: string | null
  email: string | null
  website: string | null
  hours: string | null
  lat: number | null
  lng: number | null
  source_url: string
  checked_on: string
  notes: string | null
  /** Seen only second-hand (a search index of an unreachable official page): import for review, not live. */
  pending?: boolean
  /**
   * The brand's own Google Maps link for the dealer, kept as provenance. Where
   * it resolved to a place pin, that pin is in lat/lng; "Get directions" uses
   * the pin, or else searches the name and address.
   */
  maps_url?: string | null
}

/** The sample dealerships from the original seed — not real businesses. */
const FAKE_DEALER_IDS = ['svc-001', 'svc-002']

const PROVINCE: Record<string, string> = {
  Karachi: 'Sindh', Hyderabad: 'Sindh', Sukkur: 'Sindh', Larkana: 'Sindh', Nawabshah: 'Sindh', 'Mirpur Khas': 'Sindh',
  Lahore: 'Punjab', Faisalabad: 'Punjab', Rawalpindi: 'Punjab', Multan: 'Punjab', Gujranwala: 'Punjab',
  Sialkot: 'Punjab', Sargodha: 'Punjab', Bahawalpur: 'Punjab', Sahiwal: 'Punjab', Gujrat: 'Punjab',
  Sheikhupura: 'Punjab', 'Rahim Yar Khan': 'Punjab', Jhelum: 'Punjab', Okara: 'Punjab', Kasur: 'Punjab',
  'Dera Ghazi Khan': 'Punjab', 'Wah Cantonment': 'Punjab', Chakwal: 'Punjab', Vehari: 'Punjab', Khanewal: 'Punjab',
  Islamabad: 'Islamabad Capital Territory',
  Peshawar: 'Khyber Pakhtunkhwa', Mardan: 'Khyber Pakhtunkhwa', Abbottabad: 'Khyber Pakhtunkhwa',
  Mingora: 'Khyber Pakhtunkhwa', 'Dera Ismail Khan': 'Khyber Pakhtunkhwa', Swat: 'Khyber Pakhtunkhwa',
  Quetta: 'Balochistan', Hub: 'Balochistan',
  Muzaffarabad: 'Azad Kashmir', Mirpur: 'Azad Kashmir',
  Gilgit: 'Gilgit-Baltistan',
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, ' ')
    .trim()
    .replace(/[\s_-]+/g, '-')
    .slice(0, 80)

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/**
 * Read from an archived copy rather than the live page. Such a dealer is
 * imported as `pending`, so it reaches no public page until an operator has
 * checked it against the brand's live list and approved it in /admin/services.
 */
const ARCHIVE = /^https?:\/\/web\.archive\.org\/web\/(\d{4})(\d{2})\d*\/(.+)$/

function sourceLabel(url: string): string {
  const archived = url.match(ARCHIVE)
  if (!archived) return hostOf(url)
  const month = new Date(Number(archived[1]), Number(archived[2]) - 1).toLocaleString('en-US', { month: 'short' })
  return `${hostOf(archived[3] ?? url)} (archived copy, ${month} ${archived[1]})`
}

/**
 * Whether the source's own label says this place sells cars.
 *
 * Official lists mix showrooms with service-only workshops ("2S", "Care
 * Center", "Service Workshop") and parts counters ("1S"). Those do not sell
 * cars, so they are not "Where to buy". A label naming sales wins over one
 * that also mentions service ("Sales & Service", "3S"); no label is kept.
 */
function sellsCars(type: string | null): boolean {
  if (!type || !type.trim()) return true
  if (/3S|sales|showroom|dealer|experience/i.test(type)) return true
  return !/\b[12]S\b|service|workshop|care|parts/i.test(type)
}

function isInPakistan(lat: number | null, lng: number | null): lat is number {
  return lat !== null && lng !== null && lat >= 23 && lat <= 37.5 && lng >= 60.5 && lng <= 78
}

/**
 * The first dialable number in a listed contact line.
 *
 * Official lists often put several numbers and labels in one string ("CR Dir
 * Landline # / Toll Free #: 04238866276; Dealership Contact # / UAN #: 111 880
 * 990"). A tel: link built from all of it would run the numbers together into
 * one that does not exist, so the phone field keeps the first number alone and
 * the full line, as written, goes into the description. A trailing range
 * ("34547113-6", i.e. lines 3 to 6) keeps its first line.
 */
function firstPhone(text: string | null): string {
  if (!text) return ''
  const match = text.match(/\(?\+?\d[\d\s()-]{5,}\d/)
  if (!match) return ''
  return match[0].replace(/-\d{1,2}$/, '').trim()
}

function describe(entry: DealerEntry): string {
  const brands = entry.brands.join(' and ')
  const parts = [`Authorized ${brands} dealer${entry.type ? ` (${entry.type})` : ''}.`]
  if (entry.hours) parts.push(`Hours as listed: ${entry.hours}.`)
  const phone = entry.phone?.trim()
  if (phone && phone !== firstPhone(phone)) parts.push(`Contact as listed: ${phone}.`)
  parts.push(`Listed on ${sourceLabel(entry.source_url)}, checked ${entry.checked_on}.`)
  return parts.join(' ').replace(/\.\./g, '.')
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const all = JSON.parse(readFileSync(join(process.cwd(), 'data', 'dealers.json'), 'utf8')) as DealerEntry[]
  const entries = all.filter((entry) => sellsCars(entry.type))
  if (entries.length < all.length) console.log(`Skipped ${all.length - entries.length} service/parts-only outlets.`)
  const prisma = new PrismaClient()

  const seen = new Set<string>()
  const rows = entries.map((entry) => {
    let slug = slugify(`${entry.name} ${entry.city}`)
    for (let n = 2; seen.has(slug); n++) slug = slugify(`${entry.name} ${entry.city} ${n}`)
    seen.add(slug)
    const pinned = isInPakistan(entry.lat, entry.lng)
    return {
      id: `dealer-${slug}`,
      slug,
      name: entry.name.trim(),
      category: 'dealership',
      description: describe(entry),
      street: entry.address?.trim() ?? '',
      area: entry.area?.trim() ?? '',
      city: entry.city.trim(),
      province: entry.province?.trim() || PROVINCE[entry.city.trim()] || '',
      country: 'Pakistan',
      lat: pinned ? entry.lat! : 0,
      lng: pinned ? entry.lng! : 0,
      phone: firstPhone(entry.phone),
      email: entry.email?.trim() || null,
      website: entry.website?.trim() || entry.source_url,
      brands: entry.brands.join(', '),
      operatingHours: '{}',
      status: entry.pending || ARCHIVE.test(entry.source_url) ? 'pending' : 'approved',
    }
  })
  const pending = rows.filter((row) => row.status === 'pending').length
  if (pending) console.log(`${pending} not confirmed at a live official source will be imported as pending, for review in /admin/services.`)

  console.log(`${rows.length} dealers in data/dealers.json`)
  const byBrand = new Map<string, number>()
  for (const entry of entries) for (const brand of entry.brands) byBrand.set(brand, (byBrand.get(brand) ?? 0) + 1)
  for (const [brand, count] of [...byBrand].sort()) console.log(`  ${brand.padEnd(16)} ${count}`)

  if (dryRun) {
    console.log('\nDry run: nothing written.')
    await prisma.$disconnect()
    return
  }

  const removed = await prisma.eVService.deleteMany({ where: { id: { in: FAKE_DEALER_IDS } } })
  console.log(`\nRemoved ${removed.count} sample dealership(s).`)

  for (const row of rows) {
    await prisma.eVService.upsert({ where: { id: row.id }, create: row, update: row })
  }
  console.log(`Wrote ${rows.length} dealers.`)
  await prisma.$disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
