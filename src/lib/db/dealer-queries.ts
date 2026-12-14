// src/lib/db/dealer-queries.ts
import 'server-only'

import type { EVService } from '@/lib/types'

import { prisma } from './client'
import { toPublicService } from './serialize'

/**
 * The approved dealerships that sell a brand, for "Where to buy" on a car page.
 *
 * Dealers are ordinary services in the `dealership` category; the brands they
 * sell sit in the comma-separated `brands` column ("Haval, GWM"). The database
 * narrows by substring and the exact match happens here, so "MG" never matches
 * a dealer that only lists "MINI".
 */
export function sellsBrand(brands: string | null | undefined, brand: string): boolean {
  if (!brands) return false
  const wanted = brand.trim().toLowerCase()
  return brands.split(',').some((entry) => entry.trim().toLowerCase() === wanted)
}

export async function getDealersForBrand(brand: string): Promise<EVService[]> {
  const rows = await prisma.eVService.findMany({
    where: {
      status: 'approved',
      category: 'dealership',
      brands: { contains: brand, mode: 'insensitive' },
    },
    orderBy: [{ city: 'asc' }, { name: 'asc' }],
  })
  return rows.filter((row) => sellsBrand(row.brands, brand)).map(toPublicService)
}
