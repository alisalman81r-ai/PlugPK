// src/lib/app-portal/request.ts
import 'server-only'

import { json } from '@/lib/db/app-api'

/**
 * Reading the phone app's JSON bodies and query strings, and the refusals it
 * understands. Shared by the /api/app routes (sync, business).
 *
 * The app (lib/api/plug_api.dart) reads a refusal from the body:
 *   signedOut: true   no session — it offers Sign in
 *   notPartner: true  no listing on the account — it offers the portal's front door
 *   denied: '<need>'  an operator without that permission — it opens the
 *                     Overview of `listing` with a note, as the website does
 */

export type Body = Record<string, unknown>

/** A string, cut to `max`; anything else is ''. */
export const str = (value: unknown, max = 200) => (typeof value === 'string' ? value.slice(0, max) : '')

/** A finite number; anything else is 0. */
export const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

/** An id made of word characters and dashes, or ''. */
export const id = (value: unknown) => {
  const s = str(value, 100)
  return s && /^[\w-]+$/.test(s) ? s : ''
}

/** `data:image/jpeg;base64,…` → a File the upload actions accept. */
export function fileFromDataUrl(dataUrl: string, name = 'avatar'): File | null {
  // The type here only gets the payload past this parse; upload-store reads the
  // real format from the bytes and stores WebP, so the name is never used.
  const match = /^data:(image\/(?:jpeg|png|webp|gif|avif|tiff));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl)
  if (!match) return null
  const bytes = Buffer.from(match[2]!, 'base64')
  if (bytes.length === 0 || bytes.length > 2 * 1024 * 1024) return null
  return new File([bytes], name, { type: match[1] })
}

/** The request's JSON body as an object, or null when it is not one. */
export async function readBody(request: Request): Promise<Body | null> {
  try {
    const body: unknown = await request.json()
    return body && typeof body === 'object' && !Array.isArray(body) ? (body as Body) : null
  } catch {
    return null
  }
}

export const signedOut = () => json({ ok: false, signedOut: true, message: 'Sign in to open the business portal.' }, 401)

export const notPartner = () =>
  json({ ok: false, notPartner: true, message: 'You haven’t partnered up with plugpk yet.' }, 403)

/** An operator without `need` on this listing. */
export const denied = (need: string, listing: string) =>
  json({ ok: false, denied: need, listing, message: 'You don’t have access to this on this station.' }, 403)
