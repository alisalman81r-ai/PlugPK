// src/app/api/check-in-qr/[id]/route.ts
import { checkInQr } from '@/lib/db/check-in-qr'
import { getSessionUserId } from '@/lib/db/session'

/**
 * The QR code a driver shows on arrival, as an SVG (lib/db/check-in-qr.ts).
 * Only the driver who made the booking gets their QR.
 */

export const dynamic = 'force-dynamic'

const NOT_FOUND = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })

export async function GET(request: Request, { params }: { params: { id: string } }) {
  const userId = await getSessionUserId()
  if (!userId || typeof params.id !== 'string') return NOT_FOUND()

  const result = await checkInQr(params.id, userId, request)
  if (!result.ok) {
    return result.status === 404 ? NOT_FOUND() : new Response(result.message, { status: result.status, headers: { 'Cache-Control': 'no-store' } })
  }
  return new Response(result.svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  })
}
