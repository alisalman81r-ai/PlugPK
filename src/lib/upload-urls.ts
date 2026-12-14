// src/lib/upload-urls.ts

/**
 * Recognises URLs this application's own upload action issued.
 *
 * Uploads land in one of three places: public/uploads on a developer's machine
 * (a site-relative path), Amazon S3 (an absolute URL under S3_PUBLIC_BASE_URL,
 * see src/lib/db/s3-store.ts) or the Vercel Blob store (an absolute https URL
 * on *.public.blob.vercel-storage.com). Anything that stores or
 * deletes an upload URL checks it here first, so a listing can never be made to
 * point at, or delete, an arbitrary address.
 *
 * Checking only the local prefix is what broke business sign-up in production:
 * every Blob URL failed it, so every charger photo was silently dropped.
 */

export type UploadBucket = 'chargers' | 'avatars' | 'cars' | 'stations' | 'posts'

/**
 * What a file picker offers and what the upload copy names. The server decides
 * from the file's bytes (upload-store.ts) and stores WebP whatever arrives, so
 * these only steer the picker; they are kept here so the two cannot drift.
 */
export const ACCEPTED_FORMATS = 'JPEG, PNG, WebP, GIF, AVIF or TIFF'
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/avif,image/tiff'

const BLOB_HOST_SUFFIX = '.public.blob.vercel-storage.com'

/**
 * Where uploaded pictures in S3 are read from, always ending in "/", or ''
 * when S3 is not set up. Only an https address counts: the site is served over
 * https, and a browser blocks an http picture on it.
 *
 * Server-only in practice: the browser bundle has no S3_PUBLIC_BASE_URL, so
 * there this is '' (only the format constants above are used client-side).
 */
export const S3_PUBLIC_BASE_URL = (() => {
  const raw = process.env.S3_PUBLIC_BASE_URL?.trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.search || url.hash) return ''
    return url.href.endsWith('/') ? url.href : `${url.href}/`
  } catch {
    return ''
  }
})()

/** An S3 upload is S3_PUBLIC_BASE_URL + uploads/<bucket>/<one file name>. */
export function isS3UploadUrl(bucket: UploadBucket, url: string): boolean {
  if (!S3_PUBLIC_BASE_URL || !url.startsWith(`${S3_PUBLIC_BASE_URL}uploads/${bucket}/`)) return false
  const name = url.slice(`${S3_PUBLIC_BASE_URL}uploads/${bucket}/`.length)
  return /^[\w-]+\.webp$/.test(name)
}

export function isLocalUploadUrl(bucket: UploadBucket, url: string): boolean {
  return url.startsWith(`/uploads/${bucket}/`) && !url.includes('..')
}

export function isBlobUploadUrl(bucket: UploadBucket, url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  return (
    parsed.protocol === 'https:' &&
    parsed.hostname.endsWith(BLOB_HOST_SUFFIX) &&
    parsed.pathname.startsWith(`/${bucket}/`) &&
    !parsed.pathname.includes('..')
  )
}

/** True for a URL in this bucket, from any backend. */
export function isUploadUrl(bucket: UploadBucket, url: unknown): url is string {
  return typeof url === 'string' && (isLocalUploadUrl(bucket, url) || isS3UploadUrl(bucket, url) || isBlobUploadUrl(bucket, url))
}

/**
 * The uploaded photos in a post's stored `photos` column (a JSON array).
 * Only URLs in the posts bucket count, so cleaning up after a deleted post can
 * never reach a seeded image or another bucket.
 */
export function parsePostPhotos(raw: string | null | undefined): string[] {
  try {
    const list: unknown = JSON.parse(raw ?? '[]')
    return Array.isArray(list) ? list.filter((url): url is string => isUploadUrl('posts', url)) : []
  } catch {
    return []
  }
}
