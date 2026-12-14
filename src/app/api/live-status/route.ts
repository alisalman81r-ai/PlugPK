// src/app/api/live-status/route.ts
import { NOT_REPORTED } from '@/lib/charger-status'
import { parseVenue } from '@/lib/db/booking-core'
import { applyLiveStatusOne } from '@/lib/db/live-status'
import { getBusinessAsStation, getStationById } from '@/lib/db/queries'

/**
 * Each charger's status now, for one listing: GET /api/live-status?venue=station:<id>
 * (or business:<id>). The station page is cached for minutes; this lets it
 * show a status a host set seconds ago, and Reserved the minute a booking
 * starts. Public, no personal data — the same view the page itself renders.
 */

export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }

export async function GET(request: Request) {
  const venue = parseVenue(new URL(request.url).searchParams.get('venue'))
  if (!venue) return Response.json({ error: 'Unknown listing' }, { status: 400, headers })
  try {
    const station = venue.kind === 'station' ? await getStationById(venue.id) : await getBusinessAsStation(venue.id)
    if (!station) return Response.json({ error: 'Unknown listing' }, { status: 404, headers })
    const live = await applyLiveStatusOne(station)
    return Response.json(
      {
        at: new Date().toISOString(),
        chargers: Object.fromEntries(live.connectors.map((connector) => [connector.id, connector.live ?? NOT_REPORTED])),
      },
      { headers },
    )
  } catch (error) {
    console.error('[live-status] lookup failed', venue, error)
    return Response.json({ error: 'Could not read status' }, { status: 500, headers })
  }
}
