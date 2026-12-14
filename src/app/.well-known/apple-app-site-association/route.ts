// src/app/.well-known/apple-app-site-association/route.ts
import { appleAppSiteAssociation, iosAppIds } from '@/lib/app-links'

/**
 * iOS's check before it lets the plugpk app open this site's links (see
 * src/lib/app-links.ts). Apple requires this exact path, no file extension,
 * JSON content and no redirect. Not served until an app ID is configured.
 */

export const dynamic = 'force-dynamic'

export function GET() {
  const appIds = iosAppIds()
  if (appIds.length === 0) return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return Response.json(appleAppSiteAssociation(appIds), {
    headers: { 'Cache-Control': 'public, max-age=3600' },
  })
}
