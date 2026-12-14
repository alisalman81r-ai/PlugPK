// scripts/import-curated-stations.ts
//
// Loads the researched charging-station list onto the map.
//
//   npx tsx scripts/import-curated-stations.ts            apply
//   npx tsx scripts/import-curated-stations.ts --dry-run  show what would change
//
// ── How the stations reach production ────────────────────────────────
//
// Not by running this script there. The same rows ship as a data migration
// (prisma/migrations/20261106170000_researched_charging_stations), which the
// production build applies automatically (scripts/deploy-migrate.mjs), and
// data/db-export/ carries them for a fresh setup. This script loads the list
// into a local database and is what the migration's rows are generated from
// (--sql prints them). Add or correct single stations in /admin/stations.
//
// ── Where the data comes from ─────────────────────────────────────────
//
// data/stations.json. It started as a research spreadsheet (102 rows, dated
// 2026-11-06) and every row was then checked again: each station's pin is a
// coordinate a named source published for that site — an operator, Open Charge
// Map, SaraiCharge, EVraah's motorway guide, OpenStreetMap — with the URL it
// came from and the precision it has. Nothing is placed at a town centre and
// nothing is interpolated. A row whose position no source publishes is kept in
// the file under `notImported` with the reason, and is not put on the map:
// a pin a driver navigates to has to be somewhere.
//
// A figure the sources did not give is not filled in:
//   - power not published or not agreed → maxPowerKw 0, shown as "Not stated"
//   - ports not published → ports 0, shown as "Not stated"
// Only plugs a source names are recorded; a row whose plug no source gave
// would need one before it could be added.
// Prices are not stored as the station's tariff. Where a directory listed one
// it is quoted in the description with where and when it was read.
//
// ── What it writes ────────────────────────────────────────────────────
//
// One Station per physical site (rows that were the same site under two names
// were merged in the JSON), with its connectors. Ids are stable (`rs-<slug>`),
// so re-running updates rather than duplicates; connectors are replaced
// wholesale, since the JSON is the truth for these records. Stations entered
// any other way are never touched.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PrismaClient } from '@prisma/client'

export interface CuratedConnector {
  type: 'CCS2' | 'CHAdeMO' | 'Type2' | 'GBT' | 'Type1'
  /** 0 when not published. */
  kw: number
  /** 0 when not published. */
  ports: number
}

export interface CuratedStation {
  id: string
  slug: string
  name: string
  /** Serial numbers in the source spreadsheet this station came from. */
  rows: number[]
  street: string
  area: string
  city: string
  province: string
  lat: number
  lng: number
  /** charger: the charger itself; site: the forecourt / service area; venue: the mall or building it is in. */
  precision: 'charger' | 'site' | 'venue'
  coordSource: string
  coordEvidence: string
  venueType: string
  network: string
  phone: string | null
  website: string | null
  connectors: CuratedConnector[]
  description: string
  sources: { label: string; url: string }[]
  checkedOn: string
  /**
   * Filled later from public directories (paknev.com, chargepk.com),
   * OpenStreetMap and operators' sites; absent where no source gave them.
   * Stored as the JSON the Station columns hold (OperatingHours, Amenity[]).
   */
  operatingHours?: Record<string, unknown>
  amenities?: { type: string; available: boolean; note?: string }[]
  /**
   * 'offline' when a directory reports the charger out of service;
   * 'coming-soon' when it is announced but not open yet. Absent otherwise.
   */
  status?: 'offline' | 'coming-soon'
  /** When the fields above were filled, and which source gave each one. */
  detailsCheckedOn?: string
  detailSources?: Record<string, string | string[]>
}

interface CuratedFile {
  checkedOn: string
  stations: CuratedStation[]
  notImported: { rows: number[]; name: string; city: string; reason: string }[]
}

const FILE = join(process.cwd(), 'data', 'stations.json')

export function loadCurated(): CuratedFile {
  return JSON.parse(readFileSync(FILE, 'utf8')) as CuratedFile
}

/** Plain checks the JSON must pass before anything is written. */
export function validate(file: CuratedFile): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const slugs = new Set<string>()
  const allowed = new Set(['CCS2', 'CHAdeMO', 'Type2', 'GBT', 'Type1'])
  for (const s of file.stations) {
    const at = `${s.id} (${s.name})`
    if (ids.has(s.id)) problems.push(`${at}: duplicate id`)
    if (slugs.has(s.slug)) problems.push(`${at}: duplicate slug`)
    ids.add(s.id)
    slugs.add(s.slug)
    // Pakistan, roughly: anything outside is a swapped or mistyped coordinate.
    if (!(s.lat > 23.5 && s.lat < 37.2 && s.lng > 60.8 && s.lng < 77.9)) problems.push(`${at}: coordinate outside Pakistan`)
    if (!s.coordSource.startsWith('http')) problems.push(`${at}: no coordinate source URL`)
    if (s.connectors.length === 0) problems.push(`${at}: no connectors`)
    for (const c of s.connectors) {
      if (!allowed.has(c.type)) problems.push(`${at}: unknown connector type ${c.type}`)
      if (!(c.kw >= 0 && c.kw <= 1000)) problems.push(`${at}: power out of range`)
      if (!(Number.isInteger(c.ports) && c.ports >= 0)) problems.push(`${at}: bad port count`)
    }
    const amenityTypes = new Set(['restaurant', 'hotel', 'parking', 'washroom', 'wifi', 'shopping', 'prayer', 'cafe'])
    for (const a of s.amenities ?? []) if (!amenityTypes.has(a.type)) problems.push(`${at}: unknown amenity ${a.type}`)
    if (s.operatingHours) {
      const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
      const h = s.operatingHours as Record<string, { open?: string; close?: string; isClosed?: boolean } | boolean>
      if (typeof h.is24Hours !== 'boolean') problems.push(`${at}: operatingHours without is24Hours`)
      for (const d of days) {
        const v = h[d]
        if (!v || typeof v !== 'object' || !/^\d\d:\d\d$/.test(v.open ?? '') || !/^\d\d:\d\d$/.test(v.close ?? '')) problems.push(`${at}: operatingHours.${d} malformed`)
      }
    }
    if (s.status !== undefined && s.status !== 'offline' && s.status !== 'coming-soon') problems.push(`${at}: status may only be 'offline' or 'coming-soon'`)
  }
  return problems
}

/** SQL literal. */
const q = (v: string | number | null): string =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`

/** The INSERT statements the migration carries, generated from the same JSON. */
export function toSql(file: CuratedFile): string {
  const stationRows = file.stations.map(
    (s) =>
      `      (${[
        s.id, s.slug, s.name, s.description, s.street, s.area, s.city, s.province, 'Pakistan', s.lat, s.lng,
        s.status ?? 'unknown', s.venueType, s.network, s.phone, s.website,
        JSON.stringify(s.amenities ?? []), JSON.stringify(s.operatingHours ?? {}),
      ]
        .map(q)
        .join(', ')}, '[]', false, NOW())`,
  )
  const connectorRows = file.stations.flatMap((s) =>
    s.connectors.map((c, i) => `      (${[`${s.id}-c${i}`, s.id, c.type, c.kw, c.ports, c.ports].map(q).join(', ')}, 'available', '[]')`),
  )
  return [
    '    INSERT INTO "Station" ("id", "slug", "name", "description", "street", "area", "city", "province", "country", "lat", "lng", "status", "venueType", "network", "phone", "website", "amenities", "operatingHours", "photos", "isVerified", "updatedAt")',
    '    VALUES',
    stationRows.join(',\n'),
    '    ON CONFLICT DO NOTHING;',
    '',
    '    INSERT INTO "Connector" ("id", "stationId", "type", "maxPowerKw", "ports", "availablePorts", "status", "compatibleVehicles")',
    '    VALUES',
    connectorRows.join(',\n'),
    '    ON CONFLICT DO NOTHING;',
  ].join('\n')
}

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const file = loadCurated()
  const problems = validate(file)
  if (problems.length > 0) {
    console.error('data/stations.json has problems; nothing written:\n  ' + problems.join('\n  '))
    process.exit(1)
  }

  if (process.argv.includes('--sql')) {
    console.log(toSql(file))
    return
  }

  const prisma = new PrismaClient()
  let created = 0
  let updated = 0
  for (const s of file.stations) {
    const data = {
      slug: s.slug,
      name: s.name,
      description: s.description,
      street: s.street,
      area: s.area,
      city: s.city,
      province: s.province,
      country: 'Pakistan',
      lat: s.lat,
      lng: s.lng,
      // Nothing reports these chargers' live state. 'unknown' is the honest
      // value, except where a directory reports the charger out of service.
      status: s.status ?? 'unknown',
      amenities: JSON.stringify(s.amenities ?? []),
      operatingHours: JSON.stringify(s.operatingHours ?? {}),
      venueType: s.venueType,
      // Listed by a third party, not confirmed by the operator to plugpk.
      isVerified: false,
      network: s.network,
      phone: s.phone,
      website: s.website,
    }
    const exists = await prisma.station.findUnique({ where: { id: s.id }, select: { id: true } })
    if (dryRun) {
      console.log(`${exists ? 'update' : 'create'}  ${s.id}  ${s.name}, ${s.city}  (${s.lat}, ${s.lng})  ${s.connectors.map((c) => `${c.type}:${c.kw || '?'}kW`).join(' ')}`)
      exists ? updated++ : created++
      continue
    }
    await prisma.$transaction(async (tx) => {
      if (exists) {
        await tx.station.update({ where: { id: s.id }, data })
        await tx.connector.deleteMany({ where: { stationId: s.id } })
      } else {
        await tx.station.create({ data: { ...data, id: s.id } })
      }
      await tx.connector.createMany({
        data: s.connectors.map((c, i) => ({
          id: `${s.id}-c${i}`,
          stationId: s.id,
          type: c.type,
          maxPowerKw: c.kw,
          ports: c.ports,
          availablePorts: c.ports,
          status: 'available',
          compatibleVehicles: '[]',
        })),
      })
    })
    exists ? updated++ : created++
  }

  console.log(`${dryRun ? '[dry run] would create' : 'created'} ${created}, ${dryRun ? 'would update' : 'updated'} ${updated}`)
  console.log(`not imported (no published position): ${file.notImported.length}`)
  if (!dryRun) {
    console.log(`stations in database: ${await prisma.station.count()}, connectors: ${await prisma.connector.count()}`)
  }
  await prisma.$disconnect()
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
