// src/lib/db/check-in-qr.ts
import 'server-only'

import QRCode from 'qrcode'

import { newCheckInToken } from './booking-token'
import { prisma } from './client'

/**
 * The QR code a driver shows on arrival, as an SVG. It holds one link,
 * /check-in/<token>; the host scans it with their phone camera, which opens
 * that page signed in as the host, and they confirm the check-in there.
 *
 * Only the driver who made the booking gets their QR. A booking made before
 * check-in existed gets its token the first time its QR is asked for. Used by
 * /api/check-in-qr/[id] (the website) and the phone app's booking API.
 */

const SHOWABLE = ['pending', 'confirmed', 'no-show']

export type CheckInQrResult = { ok: true; svg: string } | { ok: false; status: 404 | 500; message: string }

export async function checkInQr(bookingId: string, userId: string, request: Request): Promise<CheckInQrResult> {
  const missing = { ok: false as const, status: 404 as const, message: 'This booking has no check-in code now.' }
  if (!bookingId || bookingId.length > 64) return missing

  const booking = await prisma.chargerBooking.findUnique({ where: { id: bookingId }, select: { id: true, userId: true, status: true, checkInToken: true } })
  if (!booking || booking.userId !== userId || !SHOWABLE.includes(booking.status)) return missing

  let token = booking.checkInToken
  if (!token) {
    token = newCheckInToken()
    const written = await prisma.chargerBooking.updateMany({ where: { id: booking.id, checkInToken: null }, data: { checkInToken: token } })
    if (written.count !== 1) {
      token = (await prisma.chargerBooking.findUnique({ where: { id: booking.id }, select: { checkInToken: true } }))?.checkInToken ?? null
    }
  }
  if (!token) return missing

  // The address this site is being served from, so a QR made on the live site opens the live site.
  // Prefer a configured, trusted site URL. The forwarded-host fallback can be spoofed by a client
  // unless the proxy overwrites it, and this QR carries the check-in token, so in production we
  // require NEXT_PUBLIC_SITE_URL and fail closed rather than trust request headers. The
  // forwarded-host fallback stays only for local development.
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
  if (!configured && process.env.NODE_ENV === 'production') {
    return { ok: false, status: 500, message: 'Check-in is not configured. Set NEXT_PUBLIC_SITE_URL.' }
  }
  const forwardedHost = request.headers.get('x-forwarded-host')
  const proto = request.headers.get('x-forwarded-proto') ?? new URL(request.url).protocol.replace(':', '')
  const origin = configured || (forwardedHost ? `${proto}://${forwardedHost}` : new URL(request.url).origin)

  const svg = await QRCode.toString(`${origin}/check-in/${token}`, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#0B0C0E', light: '#FFFFFF' } })
  return { ok: true, svg }
}
