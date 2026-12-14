// src/lib/constants.ts
// ═══════════════════════════════════════════════════
// plugpk — CONSTANTS
// ═══════════════════════════════════════════════════

import type { NavLink, ConnectorType, AmenityType, ServiceCategory, PostCategory } from './types'

export const SITE_CONFIG = {
  name: 'plugpk',
  tagline: "Pakistan's EV Ecosystem Platform",
  description: 'Find charging stations, plan routes, and connect with EV owners across Pakistan.',
  url: 'https://plug.pk',
  ogImage: '/opengraph-image',
  email: 'support@qubitdynamics.ai',
  twitter: '@plugpk',
}

/**
 * The header's primary links, in the order a driver reaches for them.
 *
 * This was eight items with Cars last and two calculators sitting between
 * Services and Community as if they were destinations. Cars is the site's
 * second catalogue, so it comes early; the range converter and the charging
 * calculator are utilities, so they share one "Tools" menu (NAV_TOOLS) rather
 * than taking a slot each in the bar and the sheet.
 *
 * Partner Up covers listing a charger: it explains the offer, shows the plans
 * and the existing partners, and carries the calls to action into the form. A
 * second heading straight to /business/signup sat beside it doing the same
 * job — and that route redirects a signed-out visitor to login, so the one
 * item a new business owner would click led to a wall rather than a form.
 */
export const NAV_LINKS: NavLink[] = [
  { label: 'Map',        href: '/map' },
  { label: 'Routes',     href: '/routes' },
  { label: 'Cars',       href: '/cars' },
  { label: 'Services',   href: '/services' },
  { label: 'Community',  href: '/community' },
  { label: 'Partner Up', href: '/partners' },
  // The app's features and screens (landing-v2 app.html), last as the design has it.
  { label: 'App',        href: '/app' },
]

/** The utilities grouped under "Tools" in the header and the mobile sheet. */
export const NAV_TOOLS: NavLink[] = [
  { label: 'Charging calculator', href: '/charging-calculator' },
  { label: 'Range converter',     href: '/range-converter' },
]

/**
 * Community length limits, shared by the composer and the server.
 *
 * The form capped titles at 120 and bodies at 2,000 while the server allowed
 * 140 and 10,000, so the two disagreed about what a post could be. One set,
 * read by both: the browser's counter is a convenience, the server's check is
 * the rule.
 */
export const COMMUNITY_LIMITS = {
  title: 120,
  content: 5_000,
  comment: 2_000,
  /** Photos on one post. Four, shrunk in the browser, fit one request under the 4.5MB action limit. */
  photos: 4,
} as const

/**
 * The handful offered as shortcuts in the hero and the route planner.
 *
 * Ordered by population, not alphabetically — these are suggestions, and the
 * first three entries of an A-to-Z list ("Abbottabad, Astore, Attock") are not
 * what anybody means by popular.
 */
export const POPULAR_CITIES = [
  'Karachi',
  'Lahore',
  'Islamabad',
  'Rawalpindi',
  'Faisalabad',
  'Peshawar',
] as const

/**
 * Cities and towns across all four provinces, Azad Kashmir, Gilgit-Baltistan
 * and the capital territory. Alphabetical, because this feeds selects where
 * people scan for a name rather than browse by size.
 *
 * Besides the cities, it carries the smaller places chargers actually sit in:
 * motorway service areas named after their town (Bhera, Chakri, Hakla, Harro,
 * Painsra, Sial, Zahir Pir…), hill stations (Murree, Nathia Gali, Naran,
 * Shogran) and highway towns. A host there must be able to pick their own
 * town, not the nearest big city.
 *
 * This is geography, which is checkable. It says nothing about whether a
 * charger exists in any of them — a city appearing here only means somebody
 * can pick it when adding a station. Pickers go through cityOptions(), which
 * also keeps a stored city that is not on this list.
 */
export const PAKISTAN_CITIES = [
  'Abbottabad', 'Abdul Hakim', 'Astore', 'Attock', 'Badin',
  'Bagh', 'Bahawalnagar', 'Bahawalpur', 'Balakot', 'Bannu',
  'Batkhela', 'Bhakkar', 'Bhera', 'Bhimber', 'Chakri',
  'Chakwal', 'Chaman', 'Charsadda', 'Chilas', 'Chiniot',
  'Chitral', 'Chowk Azam', 'Dadu', 'Dera Ghazi Khan', 'Dera Ismail Khan',
  'Dera Murad Jamali', 'Faisalabad', 'Fateh Jang', 'Ghotki', 'Gilgit',
  'Gujar Khan', 'Gujranwala', 'Gujrat', 'Gwadar', 'Hafizabad',
  'Hakla', 'Hangu', 'Haripur', 'Harro', 'Hub',
  'Hunza', 'Hyderabad', 'Islamabad', 'Jacobabad', 'Jamshoro',
  'Jhang', 'Jhelum', 'Kalat', 'Kallar Kahar', 'Karachi',
  'Karak', 'Kasur', 'Khairpur', 'Khanewal', 'Kharan',
  'Khurrianwala', 'Khushab', 'Khuzdar', 'Kohat', 'Kotli',
  'Lahore', 'Lakki Marwat', 'Larkana', 'Layyah', 'Lodhran',
  'Loralai', 'Mandi Bahauddin', 'Mansehra', 'Mardan', 'Mastung',
  'Matiari', 'Mianwali', 'Mingora', 'Mirpur', 'Mirpur Khas',
  'Moro', 'Multan', 'Murree', 'Muzaffarabad', 'Muzaffargarh',
  'Nankana Sahib', 'Naran', 'Narowal', 'Nathia Gali', 'Nawabshah',
  'Nooriabad', 'Nowshera', 'Nushki', 'Okara', 'Painsra',
  'Pakpattan', 'Panjgur', 'Peshawar', 'Pindi Bhattian', 'Quetta',
  'Rahim Yar Khan', 'Rajanpur', 'Rawalakot', 'Rawalpindi', 'Sahianwala',
  'Sahiwal', 'Sambrial', 'Sanghar', 'Sargodha', 'Sheikhupura',
  'Shikarpur', 'Shogran', 'Sial', 'Sialkot', 'Sibi',
  'Skardu', 'Sukkur', 'Swabi', 'Tando Adam', 'Tando Allahyar',
  'Tank', 'Thatta', 'Timergara', 'Toba Tek Singh', 'Turbat',
  'Umerkot', 'Usta Mohammad', 'Vehari', 'Wah Cantonment', 'Zahir Pir',
  'Zhob',
]

/**
 * Not a place: the "city" of an EV service that works across the country
 * (an online parts seller, a mobile installer). The services directory
 * already treats it as covering every city (service-profile.ts), so it is
 * offered on service forms only — never for a charger, which has an address.
 */
export const NATIONWIDE = 'Nationwide'

/**
 * The options for a city picker: PAKISTAN_CITIES, with "Nationwide" first on
 * service forms, plus the record's own city when it is not on the list.
 *
 * That last part matters. A select whose stored value has no matching option
 * falls back to its first option, so opening an older or imported record (a
 * station in a town added later, a service saved as "DG Khan") to change
 * something else would quietly move it to Abbottabad on save. Keeping the
 * stored value as an option means a city only changes when someone changes it.
 */
export function cityOptions(current?: string | null, { nationwide = false }: { nationwide?: boolean } = {}): string[] {
  const lead = nationwide ? [NATIONWIDE] : []
  const cities: string[] = [...PAKISTAN_CITIES]
  // Kept exactly as stored (not trimmed), or the select would still find no match.
  const stored = current && current.trim() ? current : null
  if (stored &&!lead.includes(stored) && !cities.includes(stored)) {
    cities.push(stored)
    cities.sort((a, b) => a.localeCompare(b, 'en'))
  }
  return [...lead, ...cities]
}

export const CONNECTOR_TYPES: ConnectorType[] = [
  'CCS2', 'CHAdeMO', 'Type2', 'GBT', 'Type1'
]

export const AMENITY_TYPES: AmenityType[] = [
  'restaurant', 'hotel', 'parking',
  'washroom', 'wifi', 'shopping', 'prayer', 'cafe'
]

export const EV_MAKES = [
  {
    make: 'BYD',
    models: [
      { model: 'Atto 3', year: 2024, rangeKm: 480, connector: 'CCS2' },
      { model: 'Seal', year: 2024, rangeKm: 580, connector: 'CCS2' },
      { model: 'Han', year: 2023, rangeKm: 521, connector: 'CCS2' },
    ]
  },
  {
    make: 'MG',
    models: [
      { model: 'ZS EV', year: 2024, rangeKm: 440, connector: 'CCS2' },
      { model: 'HS PHEV', year: 2024, rangeKm: 52, connector: 'Type2' },
    ]
  },
  {
    make: 'Changan',
    models: [
      { model: 'Lumin', year: 2024, rangeKm: 301, connector: 'GBT' },
      { model: 'UNI-K PHEV', year: 2024, rangeKm: 80, connector: 'GBT' },
    ]
  },
  {
    make: 'Proton',
    models: [
      { model: 'e.MAS 7', year: 2024, rangeKm: 430, connector: 'CCS2' },
    ]
  },
  {
    make: 'BMW',
    models: [
      { model: 'i4', year: 2023, rangeKm: 590, connector: 'CCS2' },
      { model: 'iX', year: 2023, rangeKm: 630, connector: 'CCS2' },
    ]
  },
  {
    make: 'Mercedes',
    models: [
      { model: 'EQS', year: 2023, rangeKm: 770, connector: 'CCS2' },
    ]
  },
]

export const SERVICE_CATEGORIES = [
  {
    id: 'dealership',
    label: 'Dealerships',
    description: 'Authorized EV dealers across Pakistan',
    count: 24,
    icon: 'Car',
    color: 'blue',
  },
  {
    id: 'service-center',
    label: 'Service Centers',
    description: 'Certified EV service and repair',
    count: 38,
    icon: 'Wrench',
    color: 'green',
  },
  {
    id: 'home-charger-installer',
    label: 'EV Charger Installers & Suppliers',
    description: 'EV charger suppliers, installers and home charging',
    count: 19,
    icon: 'Home',
    color: 'purple',
  },
  {
    id: 'roadside-assistance',
    label: 'EV Roadside Assistance',
    description: 'Towing, flatbed and roadside help for EVs',
    count: 12,
    icon: 'LifeBuoy',
    color: 'red',
  },
]

/**
 * Typed companion to SERVICE_CATEGORIES, whose `id` infers as plain `string`.
 * Keyed by ServiceCategory so every consumer is exhaustive by construction.
 */
export interface ServiceCategoryMeta {
  label: string
  description: string
  /** Icon name, resolved to a component from @/components/ui/icons by the UI. */
  icon: 'Car' | 'Wrench' | 'Home' | 'LifeBuoy'
  /** Tailwind classes for the icon chip. */
  tone: string
  /** Tailwind gradient for card cover placeholders. */
  cover: string
}

export const SERVICE_CATEGORY_META: Record<ServiceCategory, ServiceCategoryMeta> = {
  dealership: {
    label: 'Dealerships',
    description: 'Authorized EV dealers across Pakistan',
    icon: 'Car',
    tone: 'bg-plug-blue-50 text-plug-blue-600',
    cover: 'from-plug-blue-50 to-plug-blue-100',
  },
  'service-center': {
    label: 'Service Centers',
    description: 'Certified EV service and repair',
    icon: 'Wrench',
    tone: 'bg-green-50 text-green-600',
    cover: 'from-green-50 to-green-100',
  },
  'home-charger-installer': {
    label: 'EV Charger Installers & Suppliers',
    description: 'EV charger suppliers, installers and home charging',
    icon: 'Home',
    tone: 'bg-purple-50 text-purple-600',
    cover: 'from-purple-50 to-purple-100',
  },
  'roadside-assistance': {
    label: 'EV Roadside Assistance',
    description: 'Towing, flatbed and roadside help for EVs',
    icon: 'LifeBuoy',
    tone: 'bg-red-50 text-red-600',
    cover: 'from-red-50 to-red-100',
  },
}

/** Ordered category keys — drives tab order and static route generation. */
export const SERVICE_CATEGORY_KEYS: ServiceCategory[] = [
  'dealership',
  'service-center',
  'home-charger-installer',
  'roadside-assistance',
]

/** Services offered, listed on each provider's detail page. */
export const SERVICE_OFFERINGS: Record<ServiceCategory, string[]> = {
  dealership: [
    'New EV Sales',
    'Test Drives',
    'Finance',
    'Trade-in',
    'Extended Warranty',
    'Accessories',
  ],
  'service-center': [
    'EV Diagnostics',
    'Battery Health Check',
    'Software Updates',
    'Brake Service',
    'Tyre Rotation',
    'Roadside Recovery',
  ],
  'home-charger-installer': [
    'Site Survey',
    'Charger Supply',
    'Installation',
    'Certification',
    'Smart Charger Setup',
    'Post-install Support',
  ],
  'roadside-assistance': [
    '24/7 Response',
    'Jump Start',
    'Towing Service',
    'Mobile Charging',
    'Lockout Service',
    'Tyre Assistance',
  ],
}

export interface PostCategoryMeta {
  id: PostCategory
  label: string
  color: string
  /** Icon name, resolved to a component from @/components/ui/icons by the UI. */
  icon: 'MessageCircle' | 'Zap' | 'Map' | 'Car' | 'ShoppingCart' | 'Newspaper'
  /** Tailwind classes for the unselected pill badge. */
  badge: string
  /** Tailwind background for the selected tab. */
  active: string
}

export const POST_CATEGORIES: PostCategoryMeta[] = [
  {
    id: 'general',
    label: 'General EV Talk',
    color: 'blue',
    icon: 'MessageCircle',
    badge: 'border-plug-blue-200 bg-plug-blue-50 text-plug-blue-700',
    active: 'bg-plug-blue-600 text-white',
  },
  {
    id: 'charging-experience',
    label: 'Charging',
    color: 'green',
    icon: 'Zap',
    badge: 'border-green-200 bg-green-50 text-green-700',
    active: 'bg-green-600 text-white',
  },
  {
    id: 'trip-report',
    label: 'Trip Reports',
    color: 'purple',
    icon: 'Map',
    badge: 'border-purple-200 bg-purple-50 text-purple-700',
    active: 'bg-purple-600 text-white',
  },
  {
    id: 'vehicle-review',
    label: 'Vehicle Reviews',
    color: 'amber',
    icon: 'Car',
    badge: 'border-amber-200 bg-amber-50 text-amber-700',
    active: 'bg-amber-600 text-white',
  },
  {
    id: 'buying-advice',
    label: 'Buying Advice',
    color: 'cyan',
    icon: 'ShoppingCart',
    badge: 'border-plug-cyan-200 bg-plug-cyan-50 text-plug-cyan-700',
    active: 'bg-plug-cyan-700 text-white',
  },
  {
    id: 'ev-news',
    label: 'EV News',
    color: 'red',
    icon: 'Newspaper',
    badge: 'border-red-200 bg-red-50 text-red-700',
    active: 'bg-red-600 text-white',
  },
]

/** Keyed lookup for the list above. */
export const POST_CATEGORY_META: Record<PostCategory, PostCategoryMeta> =
  POST_CATEGORIES.reduce<Record<string, PostCategoryMeta>>((accumulator, category) => {
    accumulator[category.id] = category
    return accumulator
  }, {}) as Record<PostCategory, PostCategoryMeta>

export const DEFAULT_MAP_CENTER = {
  lat: 30.3753,
  lng: 69.3451,
  zoom: 5,
}

export const LAHORE_CENTER = { lat: 31.5204, lng: 74.3587 }
export const ISLAMABAD_CENTER = { lat: 33.6844, lng: 73.0479 }
export const KARACHI_CENTER = { lat: 24.8607, lng: 67.0011 }
