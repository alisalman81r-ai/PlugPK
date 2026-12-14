// src/app/api/admin/services/export/route.ts
//
// CSV or JSON export of the EV charger installers & suppliers and EV roadside
// assistance listings, read live from the database — so it includes whatever
// the team has approved, edited or added in the admin since the research.
//
//   GET /api/admin/services/export?format=csv         (default)
//   GET /api/admin/services/export?format=json
//   &status=all                                        include pending/rejected (default: all)
//   &status=approved                                   only what the public site shows
//
// Admins only. Nothing private is in it: the applicant's contact person
// (contactName, contactRole) is deliberately left out.

import { NextResponse, type NextRequest } from 'next/server'

import { getAdminActor } from '@/lib/db/admin-access'
import { prisma } from '@/lib/db/client'
import { parseServiceProfile } from '@/lib/service-profile'

export const dynamic = 'force-dynamic'

const CATEGORIES = ['home-charger-installer', 'roadside-assistance']
const SECTION: Record<string, string> = {
  'home-charger-installer': 'EV Charger Installers & Suppliers',
  'roadside-assistance': 'EV Roadside Assistance',
}

export async function GET(request: NextRequest) {
  if (!(await getAdminActor())) return NextResponse.json({ error: 'Not authorised' }, { status: 401 })

  const format = request.nextUrl.searchParams.get('format') === 'json' ? 'json' : 'csv'
  const onlyApproved = request.nextUrl.searchParams.get('status') === 'approved'

  const rows = await prisma.eVService.findMany({
    where: { category: { in: CATEGORIES }, ...(onlyApproved ? { status: 'approved' } : {}) },
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
  })

  const records = rows.map((r) => {
    const p = parseServiceProfile(r.profile)
    const pin = !(r.lat === 0 && r.lng === 0)
    return {
      id: r.id,
      name: r.name,
      section: SECTION[r.category] ?? r.category,
      providerTypes: p?.providerTypes ?? [],
      verification: p?.verification ?? (r.isVerified ? 'verified' : 'unverified'),
      listingStatus: r.status,
      address: [r.street, r.area].filter(Boolean).join(', '),
      city: r.city,
      province: r.province,
      latitude: pin ? r.lat : null,
      longitude: pin ? r.lng : null,
      phone: r.phone,
      otherPhones: p?.otherPhones ?? [],
      whatsapp: r.whatsapp,
      email: r.email,
      website: r.website,
      facebook: p?.facebook ?? null,
      instagram: p?.instagram ?? null,
      linkedin: p?.linkedin ?? null,
      socialUrl: r.socialUrl,
      chargerBrands: p?.chargerBrands ?? [],
      chargerModels: p?.chargerModels ?? [],
      chargerTypes: p?.chargerTypes ?? [],
      powerKw: p?.powerKw ?? [],
      connectors: p?.connectors ?? [],
      homeInstall: p?.homeInstall ?? null,
      commercialInstall: p?.commercialInstall ?? null,
      open247: p?.is247 ?? null,
      evCompatible: p?.evCompatible ?? null,
      coverageCities: p?.coverageCities ?? [],
      pricing: r.pricing,
      warranty: p?.warranty ?? null,
      notes: p?.notes ?? null,
      sources: p?.sources ?? [],
      researchedOn: p?.researchedOn ?? null,
      url: `/services/${r.category}/${r.slug}`,
    }
  })

  const stamp = new Date().toISOString().slice(0, 10)
  const filename = `plugpk-ev-providers-${stamp}.${format}`
  const headers = {
    'Content-Disposition': `attachment; filename="${filename}"`,
    'Cache-Control': 'no-store',
  }

  if (format === 'json') {
    return new NextResponse(JSON.stringify({ exportedAt: new Date().toISOString(), count: records.length, records }, null, 2), {
      headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
    })
  }

  const cell = (v: unknown): string => {
    const s = Array.isArray(v)
      ? v.map((x) => (typeof x === 'object' && x !== null ? (x as { url?: string }).url ?? '' : String(x))).join('; ')
      : v === true
        ? 'yes'
        : v === false
          ? 'no'
          : v === null || v === undefined
            ? ''
            : String(v)
    // A leading = + - @ tab or carriage return can be evaluated as a formula in
    // a spreadsheet (including "-1+2" and "+1*3"), so prefix any such cell with
    // an apostrophe. A phone number like +92… keeps the apostrophe, which
    // spreadsheets hide on display — safer than letting a value run as a formula.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
  }
  const first = records[0]
  const columns = first ? (Object.keys(first) as (keyof typeof first)[]) : []
  const csv =
    '﻿' + [columns.join(','), ...records.map((r) => columns.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n'
  return new NextResponse(csv, { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } })
}
