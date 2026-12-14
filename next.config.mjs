// next.config.mjs

/**
 * Uploaded pictures in Amazon S3 (src/lib/db/s3-store.ts), read from
 * S3_PUBLIC_BASE_URL, e.g. https://<bucket>.s3.<region>.amazonaws.com/public/.
 * next/image refuses a host that is not listed, so this adds exactly that host
 * and path. Nothing is added when the setting is missing or not https.
 */
const s3Pictures = (() => {
  try {
    const url = new URL(process.env.S3_PUBLIC_BASE_URL?.trim() ?? '')
    if (url.protocol !== 'https:') return []
    const path = url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`
    return [{ protocol: 'https', hostname: url.hostname, pathname: `${path}**` }]
  } catch {
    return []
  }
})()

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,

  /**
   * Where the build output goes.
   *
   * `next build` and `next dev` share `.next` by default, so building while a
   * dev server is running overwrites the files that server is mid-flight on.
   * The page keeps rendering from memory but every Server Action call then
   * fails with "TypeError: Failed to fetch", because the action manifest it is
   * looking for has been replaced by the production one.
   *
   * Setting NEXT_DIST_DIR sends a verification build somewhere else, so a
   * type-check-by-building never disturbs a running dev server:
   *
   *   NEXT_DIST_DIR=.next-verify npm run build
   */
  distDir: process.env.NEXT_DIST_DIR || '.next',

  /**
   * Room for one photo per Server Action call.
   *
   * Uploads (charger photos, CNIC scans, payment receipts) are sent through
   * Server Actions, which refuse any body over 1 MB by default — less than a
   * typical phone photo, so the request failed before the action's own 4 MB
   * check could explain anything. 4.5 MB matches the hosting platform's own
   * ceiling: the file limit stays at 4 MB and the rest is multipart framing.
   */
  experimental: {
    serverActions: { bodySizeLimit: '4.5mb' },
  },

  /**
   * Baseline security headers on every response.
   *
   * frame-ancestors / X-Frame-Options stop the site — above all the admin
   * portal's click-to-confirm deletes — from being loaded inside someone
   * else's page and clickjacked. A full script CSP is deliberately not set
   * here: the map SDKs load from several origins and a wrong policy would
   * break them silently; frame-ancestors is the part that carries the risk.
   */
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' },
        ],
      },
      {
        source: '/admin/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
      },
    ]
  },

  /**
   * The app prototype is a static page in public/app-prototype. Next serves
   * public files only by their exact name, so the folder's own address
   * (/app-prototype, and /app-prototype/ which Next trims to it) 404'd.
   */
  async redirects() {
    return [{ source: '/app-prototype', destination: '/app-prototype/index.html', permanent: false }]
  },

  images: {
    // WebP only, which is also the Next default. AVIF was measured here at
    // 2.44s to encode a 828px variant from cold against WebP's 0.41s — six
    // times the work for 21% fewer bytes. On a first visit, where the encode
    // happens in the request path, that trade goes the wrong way. Revisit if
    // this ever sits behind a CDN that absorbs the cold cost once globally.
    formats: ['image/webp'],

    /**
     * Vercel Blob, for images uploaded through the admin portal.
     *
     * next/image refuses a remote host that is not listed here, so without this
     * every uploaded photograph 400s the moment uploads move off the local
     * filesystem — see the note in src/lib/db/upload-actions.ts.
     *
     * The hostname is per-store and unknowable at authoring time: Vercel
     * generates `<storeId>.public.blob.vercel-storage.com` when the store is
     * created. Hence the wildcard, which is scoped to that one Vercel-owned
     * suffix and matches nothing else.
     *
     * Repository images under public/ are unaffected — those are local paths
     * and never go through remotePatterns.
     */
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        pathname: '/**',
      },
      ...s3Pictures,
    ],

    // Trimmed from the defaults, which run to 3840px. Nothing here is ever
    // displayed above ~1920px, and every extra entry is another variant the
    // browser may pick and the server may have to encode from cold.
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],

    // Fixed-width slots in the product: 44/64/68/80/88px thumbnails in search
    // results, list rows and preview cards, then the card and gallery widths.
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],

    // These files are immutable — a change ships under a new URL (uploads get
    // a new name; the seeded car photographs bump CAR_PHOTO_EDITION in
    // src/lib/db/car-queries.ts). Caching an optimized variant for a year
    // avoids re-encoding it.
    minimumCacheTTL: 60 * 60 * 24 * 365,
  },
}

export default nextConfig
