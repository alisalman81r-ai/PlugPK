// src/lib/db/site-events.ts
import 'server-only'

import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

import { headers } from 'next/headers'

import { APP_CLIENT, CLIENT_HEADER } from '@/lib/request-client'

import { prisma } from './client'

/**
 * The member timeline, written by the website's own actions — for the website
 * and the mobile app alike.
 *
 * Every action that should appear in the admin's activity feed calls
 * recordSiteEvent once, after it succeeds. Where it was called from decides
 * the row's source:
 *
 *   - a Server Action from a website page (Next marks it with `Next-Action`)
 *     → source 'web';
 *   - the mobile app's API, /api/app/* (middleware.ts marks it with
 *     CLIENT_HEADER) → source 'app';
 *   - anything else (scripts, tests) → nothing is recorded.
 *
 * The app's first two routes, /api/app/sync and /api/app/session, write their
 * own rows with recordAppEvent — summaries tailored to the app, one row per
 * app gesture — so they run inside selfLoggedRoute() and the actions they call
 * stay quiet. Every other app route (the business portal, bookings, admin…)
 * relies on the actions, which is what puts applications sent from the app in
 * the feed: before, an action called from those routes recorded nothing.
 *
 * Never throws: a failed log must not fail the action it describes.
 */

/** Set while a route that writes its own activity rows is running. */
const selfLogged = new AsyncLocalStorage<true>()

/**
 * Runs an app route that records activity itself (recordAppEvent), so the
 * website actions it calls do not record the same thing a second time.
 */
export function selfLoggedRoute<T>(handler: () => Promise<T>): Promise<T> {
  return selfLogged.run(true, handler)
}

/** Where the current request came from, for the activity feed; null when it should not be recorded. */
function eventSource(): 'web' | 'app' | null {
  try {
    const h = headers()
    if (h.get('next-action') !== null) return 'web'
    if (h.get(CLIENT_HEADER) === APP_CLIENT && !selfLogged.getStore()) return 'app'
    return null
  } catch {
    // Outside a request (scripts, tests): nothing to attribute.
    return null
  }
}

export interface SiteEventInput {
  /** Who did it. Null for a visitor who was not signed in. */
  userId?: string | null
  type: string
  targetType?: string
  targetId?: string | null
  /**
   * The line the admin reads. Given the member's name ("Someone" when signed
   * out) so it is written the way the app's events are: "Ayesha posted …".
   */
  summary: (who: string) => string
  /** Name to use when there is no account (e.g. typed into a public form). */
  fallbackName?: string
}

/** Whether this request is a Server Action from a website page (not the app's API). */
export function isWebsiteRequest(): boolean {
  return fromWebsite()
}

function fromWebsite(): boolean {
  try {
    return headers().get('next-action') !== null
  } catch {
    // Outside a request (scripts, tests): nothing to attribute.
    return false
  }
}

export async function recordSiteEvent(event: SiteEventInput): Promise<void> {
  const source = eventSource()
  if (!source) return
  try {
    const user = event.userId
      ? await prisma.user.findUnique({ where: { id: event.userId }, select: { name: true, email: true } })
      : null
    const who = user?.name ?? event.fallbackName ?? 'Someone'
    if (source === 'app' && event.userId) {
      // What recordAppEvent does too: anything done in the app counts as app activity.
      await prisma.user.updateMany({ where: { id: event.userId }, data: { lastAppActiveAt: new Date() } })
    }
    await prisma.appEvent.create({
      data: {
        id: randomUUID(),
        source,
        userId: event.userId ?? null,
        userEmail: user?.email ?? null,
        type: event.type,
        targetType: event.targetType ?? null,
        targetId: event.targetId ?? null,
        summary: event.summary(who).slice(0, 300),
        createdAt: new Date(),
      },
    })
  } catch (error) {
    console.error('[site-events] could not record event', event.type, error)
  }
}
