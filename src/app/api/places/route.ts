// src/app/api/places/route.ts

import { NextResponse, type NextRequest } from 'next/server'

import { SITE_CONFIG } from '@/lib/constants'

/**
 * Places in Pakistan by name, for the route planner's From and To fields.
 *
 * The planner used to know a fixed table of about a hundred cities, so a trip
 * to Daska, a tehsil town, or a village off the motorway could not be planned
 * at all. This searches OpenStreetMap's place names through a Photon server,
 * kept to Pakistan, and returns the coordinates the planner needs.
 *
 * Through our server rather than from the browser so that answers are cached
 * (a town is looked up once a month, not once per visitor), the geocoder is a
 * setting (GEOCODER_URL) rather than baked into the bundle, and only the typed
 * text is ever sent.
 *
 * GET /api/places?q=daska&limit=6
 *   200 { places: { name, detail, lat, lng }[] }   (empty when nothing matches)
 *   400 a query shorter than two characters
 *   502 the geocoder failed
 */

const PHOTON = (process.env.GEOCODER_URL ?? 'https://photon.komoot.io').replace(/\/$/, '')

/** Pakistan, west,south,east,north. */
const BBOX = '60.8,23.5,77.8,37.1'

const MONTH = 60 * 60 * 24 * 30

interface PhotonFeature {
  geometry: { coordinates: [number, number] }
  properties: {
    name?: string
    countrycode?: string
    osm_key?: string
    osm_value?: string
    type?: string
    city?: string
    district?: string
    county?: string
    state?: string
  }
}

/** The kinds of result a driver means by a place: settlements first, then anything else named. */
const RANK: Record<string, number> = { city: 0, town: 1, district: 2, village: 3, suburb: 4, locality: 5, hamlet: 6 }

/**
 * Lower is better: towns and cities before villages and areas; an
 * administrative area ("Daska Tehsil", "Sialkot District") after the place it
 * is named for, since a driver means the town; and a name that starts with
 * what was typed before one that merely contains it.
 */
function score(p: PhotonFeature['properties'], q: string): number {
  const name = (p.name ?? '').toLowerCase()
  const typed = q.toLowerCase()
  let s = RANK[p.type ?? ''] ?? 9
  if (/\b(tehsil|district|division|union council)\b/i.test(name) || p.osm_key === 'boundary') s += 6
  if (name === typed) s -= 3
  else if (name.startsWith(typed)) s -= 1
  return s
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80)
  const limit = Math.min(8, Math.max(1, Number(request.nextUrl.searchParams.get('limit')) || 6))
  if (q.length < 2) return NextResponse.json({ error: 'Type at least two letters' }, { status: 400 })

  try {
    const url = `${PHOTON}/api/?q=${encodeURIComponent(q)}&bbox=${BBOX}&lang=en&limit=${limit * 3}`
    const res = await fetch(url, {
      // The public server's policy asks clients to name themselves.
      headers: { 'User-Agent': `plugpk-route-planner (+${SITE_CONFIG.url})` },
      next: { revalidate: MONTH },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`Photon ${res.status}`)
    const data = (await res.json()) as { features?: PhotonFeature[] }

    const seen = new Set<string>()
    const places = (data.features ?? [])
      .filter((f) => f.properties.countrycode === 'PK' && f.properties.name)
      .map((f) => ({ f, score: score(f.properties, q) }))
      .sort((a, b) => a.score - b.score)
      .map(({ f }) => f)
      .map((f) => {
        const p = f.properties
        const [lng, lat] = f.geometry.coordinates
        // "Sialkot District, Punjab" — enough to tell two Daskas apart.
        const detail = [p.city && p.city !== p.name ? p.city : null, p.county ?? p.district, p.state].filter(Boolean).join(', ')
        return { name: p.name as string, detail, lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 }
      })
      .filter((place) => {
        const key = `${place.name.toLowerCase()}|${place.detail.toLowerCase()}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, limit)

    return NextResponse.json({ places }, { headers: { 'Cache-Control': `public, max-age=86400, s-maxage=${MONTH}` } })
  } catch {
    return NextResponse.json({ error: 'Place search is unavailable right now.' }, { status: 502 })
  }
}
