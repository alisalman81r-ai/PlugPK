// src/lib/app-links.ts

/**
 * App links: which website links the plugpk phone app may open itself,
 * instead of the browser.
 *
 * Android and iOS each fetch a file from this site before letting the app
 * claim a link — /.well-known/assetlinks.json and
 * /.well-known/apple-app-site-association — and only trust it when it names
 * the exact app (Android: package + signing certificate; iOS: Team ID +
 * bundle ID). Both files are built from here.
 *
 * Only the team invite link is claimed today. Anything else on the site keeps
 * opening in the browser, so adding a path here is a deliberate choice, made
 * together with the app's own list (AndroidManifest.xml and
 * Runner.entitlements in the Flutter project), which must match it.
 *
 * Configuration (Vercel → Settings → Environment Variables). These are
 * public identifiers, not secrets — the point of the files is to publish
 * them:
 *
 *   ANDROID_APP_PACKAGE            default com.plugpk.app
 *   ANDROID_APP_SHA256_CERTS       the SHA-256 fingerprint of every key the
 *                                  installed app can be signed with, comma-
 *                                  separated ("AB:CD:…"). With Play App
 *                                  Signing that is Play's app-signing key
 *                                  (Play Console → App integrity), plus the
 *                                  upload or debug key for test builds.
 *   IOS_APP_IDS                    "<TeamID>.<bundle id>", comma-separated,
 *                                  e.g. ABCDE12345.com.plugpk.app
 *
 * Unset (or every value malformed), a file is not served at all, so the
 * platform falls back to the browser — the same as before app links existed.
 */

/** Paths the app opens, in Apple's pattern syntax (`*` = any run of characters). */
export const APP_LINK_PATHS = ['/business/invite/*'] as const

const list = (raw: string | undefined) =>
  (raw ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)

/** 32 colon-separated hex pairs, as keytool and the Play Console print them. */
const SHA256_CERT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/
/** A 10-character Apple Team ID, a dot, and a reverse-DNS bundle ID. */
const IOS_APP_ID = /^[A-Z0-9]{10}\.[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/
const ANDROID_PACKAGE = /^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/

export interface AndroidAppLink {
  packageName: string
  certificates: string[]
}

/** The Android app this site vouches for, or null when it is not configured. */
export function androidAppLink(env: NodeJS.ProcessEnv = process.env): AndroidAppLink | null {
  const packageName = (env.ANDROID_APP_PACKAGE ?? '').trim() || 'com.plugpk.app'
  if (!ANDROID_PACKAGE.test(packageName)) return null
  const certificates = list(env.ANDROID_APP_SHA256_CERTS)
    .map((cert) => cert.toUpperCase())
    .filter((cert) => SHA256_CERT.test(cert))
  return certificates.length > 0 ? { packageName, certificates: [...new Set(certificates)] } : null
}

/** The iOS app IDs this site vouches for; empty when none are configured. */
export function iosAppIds(env: NodeJS.ProcessEnv = process.env): string[] {
  return [...new Set(list(env.IOS_APP_IDS).filter((appId) => IOS_APP_ID.test(appId)))]
}

/** /.well-known/assetlinks.json — Digital Asset Links, read by Android. */
export function assetLinksJson(app: AndroidAppLink) {
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: app.packageName, sha256_cert_fingerprints: app.certificates },
    },
  ]
}

/** /.well-known/apple-app-site-association — read by iOS (14+ syntax). */
export function appleAppSiteAssociation(appIds: string[]) {
  return {
    applinks: {
      details: [
        {
          appIDs: appIds,
          components: APP_LINK_PATHS.map((path) => ({ '/': path, comment: 'Team invite links open the app' })),
        },
      ],
    },
  }
}
