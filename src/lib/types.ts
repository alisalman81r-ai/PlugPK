// src/lib/types.ts
// ═══════════════════════════════════════════════════
// plugpk — COMPLETE TYPE DEFINITIONS
// ═══════════════════════════════════════════════════

import type { LiveStatus, LiveView } from './charger-status'

// ─── Enums ──────────────────────────────────────────

export type ConnectorType =
  | 'CCS2'
  | 'CHAdeMO'
  | 'Type2'
  | 'GBT'
  | 'Type1'

export type ChargingSpeed =
  | 'slow'      // up to 7kW
  | 'fast'      // 7-50kW
  | 'rapid'     // 50-150kW
  | 'ultra'     // 150kW+

export type StationStatus =
  | 'available'
  | 'limited'
  | 'offline'
  | 'unknown'
  /** Announced but not open yet; labelled everywhere, never a route stop. See lib/station-status.ts. */
  | 'coming-soon'

/**
 * Where a charger physically sits.
 *
 * Distinct from AmenityType below, which records what is NEAR a charger. A
 * station can list a restaurant amenity and stand in a mall car park; the two
 * answer different questions and neither can be derived from the other, which
 * is why this is a stored column rather than something inferred.
 *
 * `standalone` is a charging site that is not inside anybody else's venue — a
 * dedicated forecourt on a road or in a markaz, which is what most of the
 * public network in Pakistan actually is. It was missing, so five real
 * stations sat under `other` describing a venue they do not have.
 *
 * `other` is the default and the honest answer until somebody sets it.
 */
export type VenueType =
  | 'standalone'
  | 'hotel'
  | 'restaurant'
  | 'mall'
  | 'office'
  | 'dealership'
  | 'service-center'
  | 'home'
  | 'other'

export type ConnectorStatus =
  | 'available'
  | 'in-use'
  | 'offline'

export type AmenityType =
  | 'restaurant'
  | 'hotel'
  | 'parking'
  | 'washroom'
  | 'wifi'
  | 'shopping'
  | 'prayer'
  | 'cafe'

export type ServiceCategory =
  | 'dealership'
  | 'service-center'
  | 'home-charger-installer'
  | 'roadside-assistance'

export type BusinessType =
  | 'hotel'
  | 'restaurant'
  | 'mall'
  | 'office'
  | 'dealership'
  | 'service-center'
  /** A charger at a private home, shared by whoever lives there. */
  | 'home'
  | 'other'

export type UserRole =
  | 'user'
  | 'business'
  | 'admin'

export type PostCategory =
  | 'general'
  | 'charging-experience'
  | 'trip-report'
  | 'vehicle-review'
  | 'buying-advice'
  | 'ev-news'

// ─── Location ───────────────────────────────────────

export interface Coordinates {
  lat: number
  lng: number
}

export interface Address {
  street: string
  area: string
  city: string
  province: string
  country: string
  postalCode?: string
}

// ─── Connector ──────────────────────────────────────

export interface Connector {
  id: string
  type: ConnectorType
  maxPowerKw: number
  ports: number
  availablePorts: number
  status: ConnectorStatus
  compatibleVehicles: string[]
  /**
   * What the host (or, for an operator station, the team) last reported about
   * this charger right now, and when. Raw input to `live`; screens read `live`.
   */
  report?: { status: LiveStatus; at: string | null }
  /**
   * Ports free as the host reported, while that report is recent enough to
   * mean something (FREE_PORTS_FRESH_HOURS). Self-reported, so always shown
   * with its time; feeds `live` (an Available charger says how many are free).
   */
  hostFreePorts?: number
  hostFreePortsAt?: string
  /**
   * The status to show now: the report while it is current, Occupied or
   * Reserved from bookings, Offline while the station is closed, plus open
   * driver fault reports. Set on the server by applyLiveStatus. See
   * lib/charger-status.ts.
   */
  live?: LiveView
}

// ─── Amenity ────────────────────────────────────────

export interface Amenity {
  type: AmenityType
  available: boolean
  note?: string
}

// ─── Operating Hours ────────────────────────────────

export interface DayHours {
  open: string
  close: string
  isClosed: boolean
}

export interface OperatingHours {
  is24Hours: boolean
  monday: DayHours
  tuesday: DayHours
  wednesday: DayHours
  thursday: DayHours
  friday: DayHours
  saturday: DayHours
  sunday: DayHours
}

// ─── Review ─────────────────────────────────────────

export interface Review {
  id: string
  userId: string
  userName: string
  userAvatar?: string
  userVehicle: string
  rating: number
  comment: string
  photos?: string[]
  date: string
  helpfulCount: number
  isVerified: boolean
}

// ─── Station ────────────────────────────────────────

export interface Station {
  id: string
  slug: string
  name: string
  description?: string
  address: Address
  coordinates: Coordinates
  connectors: Connector[]
  amenities: Amenity[]
  operatingHours: OperatingHours
  photos: string[]
  coverPhoto?: string
  rating: number
  reviewCount: number
  status: StationStatus
  /**
   * Hotel, mall, office and so on. See VenueType.
   *
   * Optional because the column is newer than the legacy fixtures in
   * mock-data.ts and than business-to-station.ts, which shapes an approved
   * Business into a Station. Every row that comes from the database carries it
   * — the column is NOT NULL with a default — so `undefined` here means
   * 'not a database station' rather than 'unset', and readers treat it as
   * `other`.
   */
  venueType?: VenueType
  /**
   * The plugpk team switched Verified on in the admin. Whether the public
   * badge shows also depends on verifiedAt and the station's state right now:
   * ask showsVerifiedBadge (lib/station-verification.ts), never this alone.
   */
  isVerified: boolean
  /** When the team last checked it (ISO). Absent when never checked. */
  verifiedAt?: string
  network: string
  /** Operator contact details, surfaced in the station detail sidebar. */
  phone?: string
  website?: string
  businessId?: string
  /** A partner listing that takes bookings right now (on, priced, with somewhere to pay). */
  bookable?: boolean
  /** Price per kWh in rupees, when the host or the team has published one. */
  pricePerKwh?: number
  /**
   * The host has closed the site right now: shut from the portal, or a
   * holiday or maintenance window in progress. Absent when it is open.
   */
  temporaryClosure?: { kind: 'closed' | 'holiday' | 'maintenance'; until: string | null; note: string | null }
  createdAt: string
  updatedAt: string
  reviews?: Review[]
}

// ─── Vehicle ────────────────────────────────────────

export interface EVModel {
  id: string
  /**
   * The row in src/data/pakistanVehicles.ts this describes.
   *
   * The catalogue is the single source of truth for which vehicles exist in
   * Pakistan and holds no figures; this type is the spec overlay for the
   * handful the route planner needs a real range from. The id is what keeps
   * those two from drifting into separate databases.
   *
   * Optional because a spec row may describe something not in the catalogue —
   * the Proton e.MAS 7 and Changan Lumin below are not on it.
   */
  vehicleId?: string
  make: string
  model: string
  year: number
  rangeKm: number
  batteryCapacityKwh: number
  connectorTypes: ConnectorType[]
  chargingSpeedKw: number
}

export interface UserVehicle {
  id: string
  userId: string
  evModel: EVModel
  customName?: string
  color?: string
  licensePlate?: string
  isDefault: boolean
}

// ─── Route ──────────────────────────────────────────

export interface RouteInput {
  origin: string
  originCoords: Coordinates
  destination: string
  destinationCoords: Coordinates
  vehicleId: string
  currentBatteryPercent: number
}

export interface RouteStop {
  order: number
  station: Station
  arrivalBatteryPercent: number
  departureBatteryPercent: number
  chargingTimeMinutes: number
  distanceFromPreviousKm: number
}

export interface PlannedRoute {
  id: string
  origin: string
  destination: string
  totalDistanceKm: number
  estimatedDriveTimeMinutes: number
  totalChargingTimeMinutes: number
  stops: RouteStop[]
  vehicle: EVModel
  savedAt?: string
}

// ─── EV Service ─────────────────────────────────────

export interface EVService {
  id: string
  slug: string
  name: string
  category: ServiceCategory
  description: string
  address: Address
  coordinates: Coordinates
  phone: string
  email?: string
  website?: string
  photos: string[]
  coverPhoto?: string
  rating: number
  reviewCount: number
  operatingHours: OperatingHours
  /**
   * The plugpk team switched Verified on in the admin. The public badge also
   * needs verifiedAt within six months: ask showsServiceVerifiedBadge
   * (lib/station-verification.ts), never this alone.
   */
  isVerified: boolean
  /** When the team last checked it (ISO). Absent when never checked. */
  verifiedAt?: string
  createdAt: string
  /** From the application. The contact person is for the admin only. */
  contactName?: string
  contactRole?: string
  whatsapp?: string
  socialUrl?: string
  yearEstablished?: number
  brands?: string
  pricing?: string
  /** The researched provider profile; only on rows from the EV provider research. */
  profile?: ServiceProfile
}

/**
 * How far a researched provider's details were confirmed on its own website.
 * Not the same as isVerified, which is an operator's manual tick.
 */
export type ServiceVerification = 'verified' | 'partially-verified' | 'unverified'

/**
 * The structured details collected for EV charger installers, suppliers and
 * roadside-assistance providers (data/research/ev-providers.json). Every list
 * may be empty and every flag may be null: null means "not stated by the
 * source", never "no".
 */
export interface ServiceProfile {
  verification: ServiceVerification
  /** e.g. supplier, installer, retailer, maintenance, towing, flatbed. */
  providerTypes: string[]
  /** 'AC' | 'DC' | 'Portable' */
  chargerTypes: string[]
  powerKw: number[]
  connectors: string[]
  chargerBrands: string[]
  chargerModels: string[]
  homeInstall: boolean | null
  commercialInstall: boolean | null
  is247: boolean | null
  /** Roadside only: whether EV handling is confirmed by the provider. */
  evCompatible: 'confirmed' | 'needs-confirmation' | null
  coverageCities: string[]
  otherPhones: string[]
  facebook: string | null
  instagram: string | null
  linkedin: string | null
  warranty: string | null
  notes: string | null
  sources: { label: string; url: string }[]
  /** ISO date the facts were read, e.g. 2026-11-12. */
  researchedOn: string
  /**
   * The business's own logo, copied from its official website into
   * public/images/services/logos/. `background` is the surface it was drawn
   * for (a white logo needs a dark one); `source` is where it was taken from.
   */
  logo: { src: string; background: 'light' | 'dark'; source: string } | null
}

// ─── Business ───────────────────────────────────────

export interface Business {
  id: string
  userId: string
  name: string
  type: BusinessType
  description: string
  address: Address
  coordinates: Coordinates
  phone: string
  email: string
  website?: string
  photos: string[]
  coverPhoto?: string
  stations: Station[]
  rating: number
  reviewCount: number
  isVerified: boolean
  isPremium: boolean
  operatingHours: OperatingHours
  createdAt: string
}

// ─── Community ──────────────────────────────────────

export interface CommunityPost {
  id: string
  slug: string
  userId: string
  userName: string
  userAvatar?: string
  userVehicle?: string
  title: string
  content: string
  category: PostCategory
  photos?: string[]
  likeCount: number
  commentCount: number
  isLiked?: boolean
  createdAt: string
  updatedAt: string
  comments?: Comment[]
}

export interface Comment {
  id: string
  postId: string
  userId: string
  userName: string
  userAvatar?: string
  content: string
  likeCount: number
  isLiked?: boolean
  createdAt: string
}

export interface EVClub {
  id: string
  name: string
  city: string
  memberCount: number
  description: string
  coverPhoto?: string
  isJoined?: boolean
}

// ─── User ────────────────────────────────────────────

export interface User {
  id: string
  email: string
  name: string
  avatar?: string
  role: UserRole
  city?: string
  vehicles: UserVehicle[]
  savedStations: string[]
  savedRoutes: PlannedRoute[]
  joinedAt: string
}

// ─── Filter ─────────────────────────────────────────

export interface StationFilters {
  connectorTypes: ConnectorType[]
  chargingSpeed: ChargingSpeed | null
  minRating: number
  amenities: AmenityType[]
  network: string | null
  maxDistanceKm: number | null
  /** One city, matched exactly against `address.city`; null is every city. */
  city: string | null
  /** Only listings with a charger whose current status is Available (see lib/charger-status.ts). */
  availableNow: boolean
  /** Only listings that take bookings online. */
  bookableOnly: boolean
  /** Only stations showing the Verified by plugpk badge (lib/station-verification.ts). */
  verifiedOnly: boolean
  /** Only listings that publish a price per kWh at or below this, in rupees. */
  maxPricePerKwh: number | null
}

// ─── API Response ────────────────────────────────────

export interface ApiResponse<T> {
  data: T
  error: string | null
  success: boolean
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  perPage: number
  hasMore: boolean
}

// ─── Navigation ─────────────────────────────────────

export interface NavLink {
  label: string
  href: string
  icon?: string
}

// ─── Activity ───────────────────────────────────────

export type ActivityType = 'review' | 'save' | 'route' | 'join'

export interface ActivityItem {
  id: string
  type: ActivityType
  text: string
  /** Bolded inside the feed — usually a station or route name. */
  highlight?: string
  date: string
}

// ─── Stats ──────────────────────────────────────────

export interface PlatformStats {
  totalStations: number
  totalCities: number
  totalUsers: number
  totalReviews: number
}
