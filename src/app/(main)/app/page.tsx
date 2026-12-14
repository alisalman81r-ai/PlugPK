// src/app/(main)/app/page.tsx
import type { Metadata } from 'next'

import { AppCta } from '@/components/app/AppCta'
import { AppFeatures } from '@/components/app/AppFeatures'
import { AppHero } from '@/components/app/AppHero'
import { AppJourney } from '@/components/app/AppJourney'
import { readOrFallback } from '@/lib/db/availability'
import { listPublicCars } from '@/lib/db/car-queries'
import { getCommunityFigures } from '@/lib/db/community-queries'
import { getServices } from '@/lib/db/queries'
import { POPULAR_ROUTES } from '@/lib/route-distances'

/**
 * The plugpk app — what it does and what it looks like, in the landing-v2
 * layout (app.html): the hero, then the four screens as one scroll-driven
 * drive down the page (AppJourney), then the twelve features as a bento grid,
 * one line each, then the close (AppCta): one bar with the line, the stores
 * and a QR code that opens this page on a phone.
 *
 * The app itself is not in the stores yet; the page says so ("Coming soon to
 * iOS and Android"), as the footer does.
 *
 * Every figure is counted from the rows the pages it describes read, so the
 * hero agrees with /cars, /services and /routes:
 *   Cars            the catalogue (/cars)
 *   EV ranges       its full EVs — /cars counts the same as "Full EV"
 *   Services        the published services directory (/services)
 *   Popular routes  the planner's shortcuts (POPULAR_ROUTES)
 * A database that cannot answer renders zeros rather than an error page
 * (readOrFallback), as /services does.
 *
 * Rebuilt hourly: the catalogue and the directories change a few times a week.
 */

export const revalidate = 3600

export const metadata: Metadata = {
  title: 'The plugpk app: features and screens',
  description:
    'Everything the plugpk app does: find chargers across Pakistan, plan long drives around your range, work out charging time and cost, compare EVs and talk to other drivers.',
  alternates: { canonical: '/app' },
}

export default async function AppPage() {
  const [cars, services, community] = await Promise.all([
    readOrFallback('/app cars', [] as Awaited<ReturnType<typeof listPublicCars>>, listPublicCars),
    readOrFallback('/app services', [] as Awaited<ReturnType<typeof getServices>>, getServices),
    readOrFallback('/app clubs', null as Awaited<ReturnType<typeof getCommunityFigures>> | null, getCommunityFigures),
  ])

  const stats = [
    { value: cars.length, label: 'Cars' },
    { value: cars.filter((car) => car.category === 'EV').length, label: 'EV ranges' },
    { value: services.length, label: 'Services' },
    { value: POPULAR_ROUTES.length, label: 'Popular routes' },
  ]

  return (
    <>
      <AppHero stats={stats} />
      <AppJourney />
      <AppFeatures carCount={cars.length} clubCities={community?.cities ?? 0} />
      <AppCta />
    </>
  )
}
