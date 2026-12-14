// src/components/map/filter-options.ts
import {
  Bed,
  Coffee,
  DoorOpen,
  ParkingSquare,
  ShoppingBag,
  Star,
  Utensils,
  Wifi,
  type IconType,
} from '@/components/ui/icons'

import { AMENITY_LABEL } from '@/lib/amenities'
import type { AmenityType, ChargingSpeed, ConnectorType } from '@/lib/types'

/**
 * The filter vocabulary, in one place.
 *
 * The speed buckets, the amenity labels and the connector display names were
 * each written out twice — once in the desktop panel and once in the hero band
 * — with the two copies already disagreeing about how to name a Type 2 socket.
 * Two surfaces offering the same filter under different names reads as two
 * different filters, so the lists live here and every surface imports them.
 */

export interface SpeedOption {
  value: ChargingSpeed | null
  label: string
  /** The kW range, shown wherever there is room for it. */
  range: string
}

/**
 * Price ceilings, in rupees per kWh. Only listings that publish a price can
 * match one — a listing with no price is never assumed to be cheap.
 */
export const PRICE_OPTIONS: { value: number | null; label: string }[] = [
  { value: null, label: 'Any' },
  { value: 50, label: '≤ 50' },
  { value: 75, label: '≤ 75' },
  { value: 100, label: '≤ 100' },
  { value: 150, label: '≤ 150' },
]

export const SPEED_OPTIONS: SpeedOption[] = [
  { value: null, label: 'Any', range: 'All speeds' },
  { value: 'slow', label: 'Slow', range: 'Up to 7 kW' },
  // No spaces around the dash: under each label of the rail's segmented
  // control these get ~60px, and '50 – 150 kW' with spaces needs 66.
  { value: 'fast', label: 'Fast', range: '7–50 kW' },
  { value: 'rapid', label: 'Rapid', range: '50–150 kW' },
  { value: 'ultra', label: 'Ultra', range: '150 kW+' },
]

export interface AmenityOption {
  type: AmenityType
  label: string
  icon: IconType
}

export const AMENITY_OPTIONS: AmenityOption[] = [
  { type: 'restaurant', label: AMENITY_LABEL.restaurant, icon: Utensils },
  { type: 'hotel', label: AMENITY_LABEL.hotel, icon: Bed },
  { type: 'parking', label: AMENITY_LABEL.parking, icon: ParkingSquare },
  { type: 'washroom', label: AMENITY_LABEL.washroom, icon: DoorOpen },
  { type: 'wifi', label: AMENITY_LABEL.wifi, icon: Wifi },
  { type: 'shopping', label: AMENITY_LABEL.shopping, icon: ShoppingBag },
  { type: 'prayer', label: AMENITY_LABEL.prayer, icon: Star },
  { type: 'cafe', label: AMENITY_LABEL.cafe, icon: Coffee },
]

/** How a driver reads the socket off the charger (lib/connector-labels.ts). */
export { CONNECTOR_LABEL } from '@/lib/connector-labels'

export type SortKey = 'nearest' | 'rating' | 'recent'

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'nearest', label: 'Nearest first' },
  { value: 'rating', label: 'Top rated' },
  { value: 'recent', label: 'Recently added' },
]
