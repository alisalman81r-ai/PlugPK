// src/app/business/pricing/page.tsx
import type { Metadata } from 'next'

import { BusinessDashboardLayout } from '@/components/business/BusinessDashboardLayout'
import { PricingManager } from '@/components/business/pricing/PricingManager'
import { portalListings, requireOwnerPortal } from '@/lib/db/business-queries'
import { getHostSettings, getPricing } from '@/lib/db/host-queries'

/**
 * Pricing: the price per kWh and booking advance, time-of-day prices, a
 * minimum charge, an overstay fee and a scheduled price change. For the owner
 * and for operators given Pricing — the same check the save repeats.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Pricing' }

export default async function BusinessPricingPage({
  searchParams,
}: {
  searchParams: { listing?: string | string[] }
}) {
  const portal = await requireOwnerPortal('/business/pricing', searchParams.listing, 'pricing')
  const { listing } = portal
  const [settings, extras] = await Promise.all([getHostSettings(listing.id), getPricing(listing.id)])

  return (
    <BusinessDashboardLayout title="Pricing" subtitle="What charging costs at your station" {...portalListings(portal)}>
      <PricingManager
        key={listing.id}
        businessId={listing.id}
        pricePerKwh={settings.pricePerKwh}
        bookingFee={settings.bookingFee}
        extras={extras}
      />
    </BusinessDashboardLayout>
  )
}
