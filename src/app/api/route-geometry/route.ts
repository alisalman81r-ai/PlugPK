// src/app/api/route-geometry/route.ts

import { NextResponse, type NextRequest } from 'next/server'

import { SITE_CONFIG } from '@/lib/constants'

/**
 * The road a planned trip drives, for the route planner's map.
 *
 * The planner chooses the stops from its own table of road distances; this
 * only answers "which roads join these points", so the line on the map
 * follows the motorways rather than cutting across fields. It asks an OSRM
 * server (OpenStreetMap data) for a car route through the points in order.
 *
 * ── Why through our server ────────────────────────────────────────────
 *
 *   - Caching: the same corridor (Lahore → Karachi through the same stops) is
 *     asked for again and again; Next's fetch cache keeps each answer for a
 *     week, so the public server sees one request per corridor, not one per
 *     visitor.
 *   - The routing server is a setting (ROUTING_OSRM_URL), not something baked
 *     into the browser bundle, so it can move to our own OSRM later.
 *   - Only coordinates are sent: city centres and charging stations, never
 *     anything about the visitor.
 *
 * The default is the OpenStreetMap community's public OSRM server, whose
 * usage policy allows reasonable use with attribution (the map credits
 * OpenStreetMap). For heavy traffic, run our own and point the setting at it.
 *
 * Between two points the motorway is preferred over a slightly faster road
 * through towns (pickRoute); through stops, the server's route as it is.
 *
 * GET /api/route-geometry?c=lng,lat;lng,lat;…   (2 to 12 points)
 *   200 { coordinates: [lng, lat][], distanceKm, durationMin }
 *   400 bad input · 502 the routing server failed (the map then draws
 *   straight lines and says so)
 */

// `||`, not `??`: .env.example leaves the variable present but empty, and an
// empty base made every request a relative URL that fetch rejects.
const OSRM = (process.env.ROUTING_OSRM_URL?.trim() || 'https://routing.openstreetmap.de/routed-car').replace(/\/$/, '')

/** A generous box around Pakistan: nothing outside it is a plugpk trip. */
const BOX = { west: 59, east: 80, south: 22, north: 38.5 }

const WEEK = 60 * 60 * 24 * 7

interface OsrmRoute {
  distance: number
  duration: number
  geometry: { coordinates: [number, number][] }
  legs?: { steps?: { distance: number; ref?: string; name?: string }[] }[]
}

/** How much slower than the fastest route a motorway route may be and still be preferred. */
const MOTORWAY_SLACK = 1.2

/** Metres of a route on motorways (M-1, M-2, M-4, …), from its turn-by-turn steps. */
function motorwayMetres(route: OsrmRoute): number {
  let metres = 0
  for (const leg of route.legs ?? []) {
    for (const step of leg.steps ?? []) {
      if (/\bM-?\d+\b/.test(step.ref ?? '') || /motorway/i.test(step.name ?? '')) metres += step.distance
    }
  }
  return metres
}

/**
 * Which of the routing server's routes to drive.
 *
 * The fastest route by the server's own speeds is often the old national
 * road through every town on it — Lahore to Islamabad by the GT Road through
 * Gujranwala, Gujrat and Jhelum. An EV driver wants the motorway: its service
 * areas are where the chargers are, and the driving is steadier. So among the
 * routes no more than MOTORWAY_SLACK slower than the fastest, the one with the
 * most motorway is taken (Lahore to Islamabad: M-2, 9% slower). Where they are
 * about even, the faster.
 */
function pickRoute(routes: OsrmRoute[]): OsrmRoute | undefined {
  const fastest = Math.min(...routes.map((r) => r.duration))
  const fair = routes.filter((r) => r.duration <= fastest * MOTORWAY_SLACK)
  return fair.sort((a, b) => {
    const more = motorwayMetres(b) - motorwayMetres(a)
    return Math.abs(more) > 5000 ? more : a.duration - b.duration
  })[0]
}

export async function GET(request: NextRequest) {
  const raw = request.nextUrl.searchParams.get('c') ?? ''
  const points = raw.split(';').map((pair) => pair.split(',').map(Number))
  const valid =
    points.length >= 2 &&
    points.length <= 12 &&
    points.every(
      (p) =>
        p.length === 2 &&
        p.every(Number.isFinite) &&
        p[0]! >= BOX.west &&
        p[0]! <= BOX.east &&
        p[1]! >= BOX.south &&
        p[1]! <= BOX.north,
    )
  if (!valid) return NextResponse.json({ error: 'Give 2 to 12 points in Pakistan as c=lng,lat;lng,lat' }, { status: 400 })

  // Five decimals is about a metre: enough for a road, and a stable cache key.
  const path = points.map(([lng, lat]) => `${lng!.toFixed(5)},${lat!.toFixed(5)}`).join(';')
  // Between two places (no stops yet), ask for the alternatives too: see pickRoute.
  const direct = points.length === 2
  try {
    const res = await fetch(
      `${OSRM}/route/v1/driving/${path}?overview=full&geometries=geojson&steps=${direct ? 'true&alternatives=3' : 'false'}`,
      {
        // The public server's policy asks clients to name themselves.
        headers: { 'User-Agent': `plugpk-route-planner (+${SITE_CONFIG.url})` },
        next: { revalidate: WEEK },
        signal: AbortSignal.timeout(12_000),
      },
    )
    if (!res.ok) throw new Error(`OSRM ${res.status}`)
    const data = (await res.json()) as { code: string; routes?: OsrmRoute[] }
    const route = data.code === 'Ok' && data.routes?.length ? pickRoute(data.routes) : undefined
    if (!route) throw new Error(`OSRM ${data.code}`)
    return NextResponse.json(
      {
        coordinates: route.geometry.coordinates.map(([lng, lat]) => [Math.round(lng * 1e5) / 1e5, Math.round(lat * 1e5) / 1e5]),
        distanceKm: Math.round(route.distance / 1000),
        durationMin: Math.round(route.duration / 60),
      },
      { headers: { 'Cache-Control': `public, max-age=86400, s-maxage=${WEEK}` } },
    )
  } catch {
    return NextResponse.json({ error: 'The road route could not be fetched.' }, { status: 502 })
  }
}
