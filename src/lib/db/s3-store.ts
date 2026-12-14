// src/lib/db/s3-store.ts
import 'server-only'

import { createHash, createHmac } from 'node:crypto'

import { S3_PUBLIC_BASE_URL } from '@/lib/upload-urls'

/**
 * Amazon S3 for uploaded pictures, signed by hand.
 *
 * Only two calls are ever made, a PUT of one object and a DELETE of one, so
 * the request is signed here with AWS Signature Version 4 instead of pulling in
 * the AWS SDK for them. node:crypto does all of it.
 *
 * ── Settings (all five must be set, or S3 is not used) ────────────────
 *
 *   S3_AWS_ACCESS_KEY_ID      a key allowed to put and delete in this bucket
 *   S3_AWS_SECRET_ACCESS_KEY
 *   S3_AWS_REGION             e.g. ap-south-1
 *   S3_BUCKET_NAME
 *   S3_PUBLIC_BASE_URL        where the bucket's public/ prefix is read from,
 *                             e.g. https://<bucket>.s3.<region>.amazonaws.com/public/
 *
 * The bucket keeps pictures under public/ (readable by link, from the bucket
 * policy) and everything else private. So every key written here starts with
 * public/, and no ACL header is sent: buckets made today have ACLs turned off
 * and refuse a request that carries one.
 */

const ACCESS_KEY = process.env.S3_AWS_ACCESS_KEY_ID?.trim()
const SECRET_KEY = process.env.S3_AWS_SECRET_ACCESS_KEY?.trim()
const REGION = process.env.S3_AWS_REGION?.trim()
const BUCKET = process.env.S3_BUCKET_NAME?.trim()

/** The part of the bucket that is readable by link. Matches S3_PUBLIC_BASE_URL. */
const PUBLIC_KEY_PREFIX = 'public/'

export const S3_ENABLED = Boolean(ACCESS_KEY && SECRET_KEY && REGION && BUCKET && S3_PUBLIC_BASE_URL)

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest()

/** RFC 3986 encoding of each path segment, which is what SigV4 signs. */
const encodeKey = (key: string) =>
  key
    .split('/')
    .map((part) => encodeURIComponent(part).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/')

async function send(method: 'PUT' | 'DELETE', key: string, body?: Buffer, extra: Record<string, string> = {}) {
  const host = `${BUCKET}.s3.${REGION}.amazonaws.com`
  const path = `/${encodeKey(key)}`
  const now = new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '') // 20261130T101500Z
  const day = amzDate.slice(0, 8)
  const payloadHash = sha256(body ?? '')

  const headers: Record<string, string> = {
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k.toLowerCase(), v.trim()])),
    host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  }
  const names = Object.keys(headers).sort()
  const signedHeaders = names.join(';')
  const canonicalRequest = [method, path, '', names.map((n) => `${n}:${headers[n]}\n`).join(''), signedHeaders, payloadHash].join('\n')

  const scope = `${day}/${REGION}/s3/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n')
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${SECRET_KEY}`, day), REGION!), 's3'), 'aws4_request')
  const signature = createHmac('sha256', signingKey).update(stringToSign).digest('hex')

  const { host: _host, ...sent } = headers
  return fetch(`https://${host}${path}`, {
    method,
    headers: {
      ...sent,
      Authorization: `AWS4-HMAC-SHA256 Credential=${ACCESS_KEY}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: body ? new Uint8Array(body) : undefined,
    cache: 'no-store',
  })
}

/**
 * Stores a WebP under public/<path> and returns its public URL, or null when S3
 * refused it. The cause goes to the logs (S3's own error text, never the keys).
 */
export async function s3Put(path: string, bytes: Buffer): Promise<string | null> {
  try {
    const res = await send('PUT', PUBLIC_KEY_PREFIX + path, bytes, {
      'content-type': 'image/webp',
      // Every upload gets a new name, so a stored file never changes.
      'cache-control': 'public, max-age=31536000, immutable',
    })
    if (!res.ok) {
      console.error(`[upload] S3 put failed: ${res.status}`, (await res.text()).slice(0, 500))
      return null
    }
    return S3_PUBLIC_BASE_URL + path
  } catch (error) {
    console.error('[upload] S3 put failed:', error)
    return null
  }
}

/** Deletes public/<path>. A file that is already gone counts as deleted. */
export async function s3Delete(path: string): Promise<void> {
  try {
    const res = await send('DELETE', PUBLIC_KEY_PREFIX + path)
    if (!res.ok && res.status !== 404) {
      console.error(`[upload] S3 delete failed: ${res.status}`, (await res.text()).slice(0, 500))
    }
  } catch (error) {
    console.error('[upload] S3 delete failed:', error)
  }
}
