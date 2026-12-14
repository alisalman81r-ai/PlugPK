// src/app/.well-known/assetlinks.json/route.ts
import { androidAppLink, assetLinksJson } from '@/lib/app-links'

/**
 * Android's check before it lets the plugpk app open this site's links (see
 * src/lib/app-links.ts). Served straight, with no redirect, as Android
 * requires. Not served until the app's signing certificate is configured.
 */

export const dynamic = 'force-dynamic'

export function GET() {
  const app = androidAppLink()
  if (!app) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return Response.json(assetLinksJson(app), {
    headers: { 'Cache-Control': 'public, max-age=3600', 'Access-Control-Allow-Origin': '*' },
  })
}
