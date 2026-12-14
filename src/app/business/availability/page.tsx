// src/app/business/availability/page.tsx
import { redirect } from 'next/navigation'

/**
 * Availability now lives on the Overview page: the charger status board was
 * here and there both, so it is kept in one place, and closing the station is
 * done under Opening hours › Holidays, maintenance and closures. This address
 * stays for old links and bookmarks, and sends them to Overview with the same
 * listing selected.
 */

export const dynamic = 'force-dynamic'

export default function BusinessAvailabilityPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[] }
}) {
  const listing = Array.isArray(searchParams.listing) ? searchParams.listing[0] : searchParams.listing
  redirect(listing ? `/business/dashboard?listing=${encodeURIComponent(listing)}` : '/business/dashboard')
}
