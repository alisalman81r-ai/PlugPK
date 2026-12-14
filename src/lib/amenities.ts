// src/lib/amenities.ts
import type { AmenityType } from './types'

/**
 * The amenities a charger listing can say it has, in display order — the same
 * AmenityType values the Station table uses, so a partner listing and a
 * plugpk station answer the map's amenity filter the same way.
 *
 * A plain module: the server parses and checks with it, the editor lists it.
 */
export const AMENITY_TYPES: AmenityType[] = ['parking', 'washroom', 'prayer', 'cafe', 'restaurant', 'wifi', 'shopping', 'hotel']

/**
 * What each amenity is called on screen. Here rather than only beside the
 * map's icons (components/map/filter-options.ts) so the server — the phone
 * app's API — can send the same words without importing icon components.
 */
export const AMENITY_LABEL: Record<AmenityType, string> = {
  restaurant: 'Restaurant',
  hotel: 'Hotel',
  parking: 'Parking',
  washroom: 'Washroom',
  wifi: 'WiFi',
  shopping: 'Shopping',
  prayer: 'Prayer',
  cafe: 'Café',
}

export function isAmenityType(value: unknown): value is AmenityType {
  return typeof value === 'string' && (AMENITY_TYPES as string[]).includes(value)
}

/** The stored column or a submitted list: known types only, once each, in display order. */
export function parseAmenities(value: unknown): AmenityType[] {
  let list: unknown = value
  if (typeof value === 'string') {
    try {
      list = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  const wanted = new Set(list.filter(isAmenityType))
  return AMENITY_TYPES.filter((type) => wanted.has(type))
}
