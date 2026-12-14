// src/app/api/app/catalog/route.ts
//
// The phone app's catalogue, live: stations, cars, services and station photo
// credits, in exactly the shape of the app's bundled assets/data/plug_data.json
// (src/lib/app-portal/catalog.ts). The app keeps showing its bundled copy and
// swaps this in, so a station, price or service changed on the website reaches
// the app without a new release.
//
//   GET /api/app/catalog                 { ok, version, builtAt, stations, cars, services, stationPhotoCredits }
//   GET /api/app/catalog?have=<version>  { ok, unchanged: true, version } when nothing changed
//   If-None-Match: "<version>"           304 when nothing changed
//
// The same for every visitor, so it can be cached at the edge: for five
// minutes, then served stale for up to a day while it is rebuilt. An edit on
// the website reaches the app within about five minutes.

import { NextResponse } from 'next/server'

import { buildAppCatalog } from '@/lib/app-portal/catalog'

export const dynamic = 'force-dynamic'

const CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400'

export async function GET(request: Request) {
  const catalog = await buildAppCatalog()
  const etag = `"${catalog.version}"`
  const headers = { 'Cache-Control': CACHE, ETag: etag }

  const have = new URL(request.url).searchParams.get('have')
  if (have && have === catalog.version) {
    return NextResponse.json({ ok: true, unchanged: true, version: catalog.version }, { headers })
  }
  if (request.headers.get('if-none-match') === etag) {
    return new NextResponse(null, { status: 304, headers })
  }
  return NextResponse.json({ ok: true, ...catalog }, { headers })
}
