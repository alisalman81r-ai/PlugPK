// src/app/layout.tsx
import type { Metadata } from 'next'
import './globals.css'

import { fontVariables } from './fonts'

import { MotionProvider } from '@/components/motion/MotionProvider'
import { SITE_CONFIG } from '@/lib/constants'

export const metadata: Metadata = {
  title: {
    default: "plugpk — Pakistan's EV Ecosystem Platform",
    template: '%s | plugpk',
  },
  description:
    'Find EV charging stations, plan long-distance routes, and connect with EV owners across Pakistan.',
  // Resolves every relative image and canonical path — including the generated
  // opengraph-image — to plugpk rather than localhost:3000.
  metadataBase: new URL(SITE_CONFIG.url),
  keywords: [
    'EV charging Pakistan',
    'electric vehicle charging',
    'charging stations Pakistan',
    'EV route planner Pakistan',
    'BYD charging Pakistan',
    'MG ZS EV charging',
  ],
  /*
    No `url` and no `images` here, on purpose.

    `url: 'https://plug.pk'` was inherited by every page that did not set its
    own, so a car page or a station shared to WhatsApp announced itself as the
    homepage. No og:url is better than a wrong one.

    The image was /og-image.jpg, which never existed. The share card is now
    src/app/opengraph-image.tsx, which Next attaches to every route below the
    root automatically — naming an image here would override it.
  */
  openGraph: {
    type: 'website',
    locale: 'en_PK',
    siteName: SITE_CONFIG.name,
    title: "plugpk — Pakistan's EV Ecosystem Platform",
    description: 'Find EV charging stations and plan EV routes across Pakistan.',
  },
  twitter: {
    card: 'summary_large_image',
    title: "plugpk — Pakistan's EV Ecosystem Platform",
    description: 'Find EV charging stations and plan EV routes across Pakistan.',
  },
  robots: {
    index: true,
    follow: true,
  },
}

/**
 * Only html/body live here. Site chrome (navbar, footer, tab bar) belongs to
 * the (main) route group, so the (auth) group and the onboarding flow render
 * without it — a route-group layout nests inside the root, it cannot replace it.
 */
export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      // The `js` class (set below before first paint) and Lenis's classes are
      // added in the browser, not by React.
      suppressHydrationWarning
      className={fontVariables}
    >
      <head>
        {/* Marks script as running before first paint, so content waiting for a
            scroll reveal is hidden from the start rather than flashing. Without
            script nothing is hidden. See [data-reveal] in globals.css. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body className="bg-chalk font-sans text-ink antialiased [font-synthesis:none] selection:bg-volt selection:text-ink">
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  )
}
