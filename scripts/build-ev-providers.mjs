// scripts/build-ev-providers.mjs
//
// One source of truth for the EV charger and roadside-assistance research:
// data/research/ev-providers.json. This script derives everything else from it.
//
//   node scripts/build-ev-providers.mjs          writes the CSV, the migration SQL
//                                                and the db-export rows
//   node scripts/build-ev-providers.mjs --check  exits 1 if any derived file is stale
//
// Outputs
//   data/research/ev-providers.csv               flat export (one row per provider)
//   prisma/migrations/20261112120000_ev_service_profile_and_ev_providers/migration.sql
//   data/db-export/eVService.json                research rows appended (existing rows untouched)
//
// It never edits or removes an existing row: the migration inserts with
// ON CONFLICT DO NOTHING, and db-export rows are only appended when their id
// is not already there.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const check = process.argv.includes('--check')
const src = JSON.parse(readFileSync(join(root, 'data/research/ev-providers.json'), 'utf8'))
const CREATED_AT = `${src.researchedOn}T00:00:00.000Z`

/* ── Validation: the rules the research was done under ─────────────── */
const problems = []
const ids = new Set()
const slugs = new Set()
for (const r of src.records) {
  if (ids.has(r.id)) problems.push(`duplicate id ${r.id}`)
  if (slugs.has(r.slug)) problems.push(`duplicate slug ${r.slug}`)
  ids.add(r.id)
  slugs.add(r.slug)
  if (!['home-charger-installer', 'roadside-assistance'].includes(r.category)) problems.push(`${r.id}: category ${r.category}`)
  if (!['verified', 'partially-verified', 'unverified'].includes(r.profile.verification)) problems.push(`${r.id}: verification`)
  if (!r.profile.sources?.length) problems.push(`${r.id}: no source URL`)
  if (r.profile.verification === 'unverified' && r.status !== 'pending') problems.push(`${r.id}: unverified rows must be pending`)
  if (r.category === 'roadside-assistance' && r.profile.evCompatible !== 'confirmed' && r.profile.evCompatible !== 'needs-confirmation')
    problems.push(`${r.id}: roadside rows need evCompatible`)
  const noPin = r.lat === 0 && r.lng === 0
  if (!noPin && !(r.lat >= 23 && r.lat <= 37.5 && r.lng >= 60.5 && r.lng <= 78)) problems.push(`${r.id}: coordinates outside Pakistan`)
  if (/solar/i.test(r.name)) problems.push(`${r.id}: solar in name`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}

/* ── Rows as the EVService table holds them ────────────────────────── */
const toRow = (r) => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  category: r.category,
  description: r.description,
  street: r.street,
  area: r.area,
  city: r.city,
  province: r.province,
  country: 'Pakistan',
  postalCode: r.postalCode,
  lat: r.lat,
  lng: r.lng,
  phone: r.phone,
  email: r.email,
  website: r.website,
  photos: '[]',
  coverPhoto: null,
  contactName: null,
  contactRole: null,
  whatsapp: r.whatsapp,
  socialUrl: r.socialUrl,
  yearEstablished: null,
  brands: r.brands ?? null,
  pricing: r.pricing,
  profile: JSON.stringify(r.profile),
  rating: 0,
  reviewCount: 0,
  operatingHours: '{}',
  isVerified: false,
  status: r.status,
  submittedAt: null,
  userId: null,
  reviewNote: null,
  createdAt: CREATED_AT,
})
const rows = src.records.map(toRow)

/* ── CSV ───────────────────────────────────────────────────────────── */
const list = (a) => (a ?? []).join('; ')
const yn = (v) => (v === true ? 'yes' : v === false ? 'no' : '')
const CSV_COLUMNS = [
  ['name', (r) => r.name],
  ['section', (r) => (r.category === 'roadside-assistance' ? 'EV Roadside Assistance' : 'EV Charger Installers & Suppliers')],
  ['provider_types', (r) => list(r.profile.providerTypes)],
  ['verification', (r) => r.profile.verification],
  ['listing_status', (r) => r.status],
  ['address', (r) => [r.street, r.area].filter(Boolean).join(', ')],
  ['city', (r) => r.city],
  ['province', (r) => r.province],
  ['latitude', (r) => (r.lat === 0 && r.lng === 0 ? '' : r.lat)],
  ['longitude', (r) => (r.lat === 0 && r.lng === 0 ? '' : r.lng)],
  ['phone', (r) => r.phone],
  ['other_phones', (r) => list(r.profile.otherPhones)],
  ['whatsapp', (r) => r.whatsapp ?? ''],
  ['email', (r) => r.email ?? ''],
  ['website', (r) => r.website ?? ''],
  ['facebook', (r) => r.profile.facebook ?? ''],
  ['instagram', (r) => r.profile.instagram ?? ''],
  ['linkedin', (r) => r.profile.linkedin ?? ''],
  ['charger_brands', (r) => list(r.profile.chargerBrands)],
  ['charger_models', (r) => list(r.profile.chargerModels)],
  ['charger_types', (r) => list(r.profile.chargerTypes)],
  ['power_kw', (r) => list(r.profile.powerKw)],
  ['connectors', (r) => list(r.profile.connectors)],
  ['home_installation', (r) => yn(r.profile.homeInstall)],
  ['commercial_installation', (r) => yn(r.profile.commercialInstall)],
  ['open_24_7', (r) => yn(r.profile.is247)],
  ['ev_compatible_roadside', (r) => r.profile.evCompatible ?? ''],
  ['coverage_cities', (r) => list(r.profile.coverageCities)],
  ['pricing', (r) => r.pricing ?? ''],
  ['warranty', (r) => r.profile.warranty ?? ''],
  ['notes', (r) => r.profile.notes ?? ''],
  ['source_urls', (r) => r.profile.sources.map((s) => s.url).join(' ')],
  ['researched_on', (r) => r.profile.researchedOn],
]
const cell = (v) => {
  const s = String(v ?? '')
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const csv =
  '﻿' +
  [CSV_COLUMNS.map(([h]) => h).join(','), ...src.records.map((r) => CSV_COLUMNS.map(([, f]) => cell(f(r))).join(','))].join('\r\n') +
  '\r\n'

/* ── Migration SQL ─────────────────────────────────────────────────── */
const COLS = Object.keys(rows[0])
const lit = (v) => {
  if (v === null || v === undefined) return 'NULL'
  if (typeof v === 'number') return String(v)
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  return `'${String(v).replace(/'/g, "''")}'`
}
const sql = `-- EV charger installers & suppliers and EV roadside assistance, 12 November 2026.
--
-- 1. SCHEMA (additive): a nullable "profile" column on "EVService" for the researched
--    provider profile — verification level, charger types, power, connectors, coverage,
--    social links and source URLs — as JSON. Existing rows keep NULL; nothing else changes.
--
-- 2. DATA: ${rows.length} researched providers from data/research/ev-providers.json, which
--    carries the source URL for every record. GENERATED by scripts/build-ev-providers.mjs;
--    edit the JSON and re-run the script rather than editing this file.
--
--    Rows marked "unverified" are inserted as status 'pending', so they appear only in the
--    admin queue until someone approves them. No solar companies.
--
-- Guard: the rows are inserted only into a database that already holds services; a fresh
-- install loads them from data/db-export/eVService.json instead. ON CONFLICT DO NOTHING,
-- so an existing row with the same id or slug is left exactly as it is.

ALTER TABLE "EVService" ADD COLUMN IF NOT EXISTS "profile" TEXT;

DO $mig$
BEGIN
  IF EXISTS (SELECT 1 FROM "EVService" LIMIT 1) THEN
    INSERT INTO "EVService" (${COLS.map((c) => `"${c}"`).join(', ')})
    VALUES
${rows.map((row) => `      (${COLS.map((c) => (c === 'createdAt' ? `${lit(row[c])}::timestamp` : lit(row[c]))).join(', ')})`).join(',\n')}
    ON CONFLICT DO NOTHING;
  END IF;
END
$mig$;
`
const migDir = join(root, 'prisma/migrations/20261112120000_ev_service_profile_and_ev_providers')

/* ── db-export ─────────────────────────────────────────────────────── */
const exportFile = join(root, 'data/db-export/eVService.json')
const existing = JSON.parse(readFileSync(exportFile, 'utf8'))
const have = new Set(existing.map((r) => r.id))
const haveSlug = new Set(existing.map((r) => r.slug))
// Rows this research owns (same id) are refreshed in place, so a correction
// to the JSON reaches the export; every other row is left exactly as it is.
const fresh = new Map(rows.map((row) => [row.id, row]))
const merged = existing.map((r) => fresh.get(r.id) ?? r)
for (const row of rows) if (!have.has(row.id) && !haveSlug.has(row.slug)) merged.push(row)
// Keep each file's own line endings, so a diff shows only the appended rows.
const eolOf = (file) => (readFileSync(file, 'utf8').includes('\r\n') ? '\r\n' : '\n')
const withEol = (text, eol) => text.replace(/\n/g, eol)
const exportJson = withEol(JSON.stringify(merged, null, 2) + '\n', eolOf(exportFile))

const manifestFile = join(root, 'data/db-export/_manifest.json')
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'))
const entry = manifest.models.find((m) => m.model === 'EVService')
const delta = merged.length - entry.rows
entry.rows = merged.length
manifest.totalRows += delta
const manifestJson = withEol(JSON.stringify(manifest, null, 2) + '\n', eolOf(manifestFile))

/* ── Write or check ────────────────────────────────────────────────── */
const outputs = [
  [join(root, 'data/research/ev-providers.csv'), csv],
  [join(migDir, 'migration.sql'), sql],
  [exportFile, exportJson],
  [manifestFile, manifestJson],
]
if (check) {
  const stale = outputs.filter(([file, body]) => !existsSync(file) || readFileSync(file, 'utf8').replace(/\r\n/g, '\n') !== body.replace(/\r\n/g, '\n'))
  if (stale.length) {
    console.error('Stale:\n' + stale.map(([f]) => '  ' + f).join('\n'))
    process.exit(1)
  }
  console.log('EV provider exports are up to date.')
} else {
  mkdirSync(migDir, { recursive: true })
  for (const [file, body] of outputs) writeFileSync(file, body)
  console.log(`${rows.length} providers -> CSV, migration, db-export (${delta} new export rows, research rows refreshed).`)
}
