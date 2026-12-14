// src/lib/business-types.ts

/**
 * The kinds of charger listing, as the owner picks them on the profile form.
 *
 * A plain module so both the profile editor (a client component) and the
 * phone app's API (a route handler) offer the same list. The server checks a
 * submitted value against its own list in business-actions.ts.
 */
export const BUSINESS_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'hotel', label: 'Hotel' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'mall', label: 'Shopping Mall' },
  { value: 'office', label: 'Office' },
  { value: 'dealership', label: 'Dealership' },
  { value: 'service-center', label: 'Service Center' },
  { value: 'home', label: 'Home Charger' },
]

/** The longest description the profile form takes. */
export const MAX_BUSINESS_DESCRIPTION = 600
