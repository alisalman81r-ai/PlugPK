// src/hooks/useStations.ts
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'

import { showsVerifiedBadge } from '@/lib/station-verification'
import type { ChargingSpeed, ConnectorType, Coordinates, Station, StationFilters } from '@/lib/types'
import { calculateDistance, getMaxPower } from '@/lib/utils'

import { PRICE_OPTIONS } from '@/components/map/filter-options'

const defaultFilters: StationFilters = {
  connectorTypes: [],
  chargingSpeed: null,
  // Kept in the shared type but never offered: there is no live feed from the
  // hardware, so "available now" was a filter on a guess. See FilterRail.
  minRating: 0,
  amenities: [],
  network: null,
  maxDistanceKm: null,
  city: null,
  availableNow: false,
  bookableOnly: false,
  verifiedOnly: false,
  maxPricePerKwh: null,
}

export type StationWithDistance = Station & { distanceKm?: number }

export interface UseStationsReturn {
  stations: Station[]
  filteredStations: Station[]
  filters: StationFilters
  isLoading: boolean
  selectedStation: Station | null
  setSelectedStation: (station: Station | null) => void
  updateFilter: <K extends keyof StationFilters>(key: K, value: StationFilters[K]) => void
  resetFilters: () => void
  activeFilterCount: number
  searchQuery: string
  setSearchQuery: (query: string) => void
  userLocation: Coordinates | null
  /**
   * Asks the browser for a position and, if given, sorts by it. The "find
   * chargers near me" button used to ask and then throw the answer away.
   * `onSettled` runs either way, so a spinner can stop.
   */
  locate: (onSettled?: () => void) => void
  stationsWithDistance: StationWithDistance[]
  /**
   * Every city with a station that passes the other filters and the search,
   * most stations first. The city filter itself is left out of the count, so
   * the number next to Karachi means "how many if you switched to Karachi".
   */
  cityCounts: { city: string; count: number }[]
  /** Stations per plug under the other filters (the plug filter left out). */
  plugCounts: Partial<Record<ConnectorType, number>>
  /** Stations per speed under the other filters (the speed filter left out); `any` is their total. */
  speedCounts: Partial<Record<ChargingSpeed | 'any', number>>
  /** How many would show with Available now / Bookable online switched on, the rest as they are. */
  nowCounts: { available: number; bookable: number; verified: number }
  /** Stations per price ceiling under the other filters; the key is the ceiling, `any` is every station. */
  priceCounts: Record<string, number>
}

/** Speed buckets mirror the thresholds documented on StationFilters. */
function matchesSpeed(maxPowerKw: number, speed: NonNullable<StationFilters['chargingSpeed']>) {
  switch (speed) {
    case 'slow':
      return maxPowerKw < 7
    case 'fast':
      return maxPowerKw >= 7 && maxPowerKw < 50
    case 'rapid':
      return maxPowerKw >= 50 && maxPowerKw < 150
    case 'ultra':
      return maxPowerKw >= 150
  }
}

const SPEEDS: readonly ChargingSpeed[] = ['slow', 'fast', 'rapid', 'ultra']

/** A charger here is reported available now (a current report, not a stored default). */
function isAvailableNow(station: Station): boolean {
  return station.connectors.some((connector) => connector.live?.status === 'available')
}

/**
 * Whether a station passes the filters and the search. `skip` leaves one
 * filter out, for the counts that describe what changing it would show.
 */
function matches(station: Station, filters: StationFilters, query: string, skip?: keyof StationFilters): boolean {
  if (skip !== 'connectorTypes' && filters.connectorTypes.length > 0) {
    if (!station.connectors.some((connector) => filters.connectorTypes.includes(connector.type))) return false
  }
  if (skip !== 'chargingSpeed' && filters.chargingSpeed !== null) {
    const maxPower = station.connectors.length > 0 ? getMaxPower(station) : 0
    if (!matchesSpeed(maxPower, filters.chargingSpeed)) return false
  }
  if (skip !== 'minRating' && station.rating < filters.minRating) return false
  if (skip !== 'amenities' && filters.amenities.length > 0) {
    const hasAll = filters.amenities.every((type) =>
      station.amenities.some((amenity) => amenity.type === type && amenity.available),
    )
    if (!hasAll) return false
  }
  if (skip !== 'network' && filters.network !== null && station.network !== filters.network) return false
  if (skip !== 'city' && filters.city !== null && station.address.city !== filters.city) return false
  if (skip !== 'availableNow' && filters.availableNow && !isAvailableNow(station)) return false
  if (skip !== 'bookableOnly' && filters.bookableOnly && !station.bookable) return false
  if (skip !== 'verifiedOnly' && filters.verifiedOnly && !showsVerifiedBadge(station)) return false
  if (skip !== 'maxPricePerKwh' && filters.maxPricePerKwh !== null) {
    if (!station.pricePerKwh || station.pricePerKwh > filters.maxPricePerKwh) return false
  }
  if (query.length > 0) {
    const haystack = [station.name, station.address.city, station.address.area].join(' ').toLowerCase()
    if (!haystack.includes(query)) return false
  }
  return true
}

export interface UseStationsOptions {
  /**
   * Every listing the map can show — database stations and approved business
   * listings — loaded by the /map server page and passed down.
   */
  stations: Station[]
  /** Seeds the search box from the URL, so a /map?q=... link lands filtered. */
  initialQuery?: string
}

export function useStations(options: UseStationsOptions): UseStationsReturn {
  const [filters, setFilters] = useState<StationFilters>(defaultFilters)
  const [selectedStation, setSelectedStation] = useState<Station | null>(null)
  const [searchQuery, setSearchQuery] = useState(options.initialQuery ?? '')
  const [userLocation, setUserLocation] = useState<Coordinates | null>(null)
  /*
    The map's listings arrive as a prop from the server page.

    They used to be `[...MOCK_STATIONS, ...partnerStations]`: six fixtures
    compiled into the browser bundle, plus approved businesses fetched from
    /api/businesses after mount. So the map never showed a station an operator
    had added or edited, the fixtures shipped to every visitor, and the pins
    arrived a round trip after the page. Reading the database on the server
    fixes all three, and there is nothing left to load here.
  */
  const stations = options.stations
  const isLoading = false

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
      },
      // Denied or unavailable is a normal outcome, not an error state.
      () => setUserLocation(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300_000 },
    )
  }, [])

  const locate = useCallback((onSettled?: () => void) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onSettled?.()
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setUserLocation({ lat: position.coords.latitude, lng: position.coords.longitude })
        onSettled?.()
      },
      () => onSettled?.(),
      { enableHighAccuracy: true, timeout: 8000 },
    )
  }, [])

  const updateFilter = useCallback(
    <K extends keyof StationFilters>(key: K, value: StationFilters[K]) => {
      setFilters((current) => ({ ...current, [key]: value }))
    },
    [],
  )

  const resetFilters = useCallback(() => {
    setFilters(defaultFilters)
  }, [])

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (filters.connectorTypes.length > 0) count += 1
    if (filters.chargingSpeed !== null) count += 1
    if (filters.minRating > 0) count += 1
    if (filters.amenities.length > 0) count += 1
    if (filters.network !== null) count += 1
    if (filters.maxDistanceKm !== null) count += 1
    if (filters.city !== null) count += 1
    if (filters.availableNow) count += 1
    if (filters.bookableOnly) count += 1
    if (filters.verifiedOnly) count += 1
    if (filters.maxPricePerKwh !== null) count += 1
    return count
  }, [filters])

  const query = searchQuery.trim().toLowerCase()

  /** Everything but the city, so the city list can count what each choice would show. */
  const matchedExceptCity = useMemo(
    () => stations.filter((station) => matches(station, filters, query, 'city')),
    [stations, filters, query],
  )

  const filteredStations = useMemo(
    () =>
      filters.city === null
        ? matchedExceptCity
        : matchedExceptCity.filter((station) => station.address.city === filters.city),
    [matchedExceptCity, filters.city],
  )

  const cityCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const station of matchedExceptCity) {
      counts.set(station.address.city, (counts.get(station.address.city) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count || a.city.localeCompare(b.city))
  }, [matchedExceptCity])

  /* The same idea for plugs and speeds: each count leaves its own filter out,
     so the figure on a choice is what choosing it would show. */
  const plugCounts = useMemo(() => {
    const out: Partial<Record<ConnectorType, number>> = {}
    for (const station of stations) {
      if (!matches(station, filters, query, 'connectorTypes')) continue
      for (const type of new Set(station.connectors.map((connector) => connector.type))) out[type] = (out[type] ?? 0) + 1
    }
    return out
  }, [stations, filters, query])

  const speedCounts = useMemo(() => {
    const out: Partial<Record<ChargingSpeed | 'any', number>> = {}
    for (const station of stations) {
      if (!matches(station, filters, query, 'chargingSpeed')) continue
      out.any = (out.any ?? 0) + 1
      const kw = station.connectors.length > 0 ? getMaxPower(station) : 0
      for (const speed of SPEEDS) if (matchesSpeed(kw, speed)) out[speed] = (out[speed] ?? 0) + 1
    }
    return out
  }, [stations, filters, query])

  const nowCounts = useMemo(() => {
    let available = 0
    let bookable = 0
    let verified = 0
    for (const station of stations) {
      if (isAvailableNow(station) && matches(station, filters, query, 'availableNow')) available += 1
      if (station.bookable && matches(station, filters, query, 'bookableOnly')) bookable += 1
      if (showsVerifiedBadge(station) && matches(station, filters, query, 'verifiedOnly')) verified += 1
    }
    return { available, bookable, verified }
  }, [stations, filters, query])

  const priceCounts = useMemo(() => {
    const out: Record<string, number> = { any: 0 }
    for (const station of stations) {
      if (!matches(station, filters, query, 'maxPricePerKwh')) continue
      out.any = (out.any ?? 0) + 1
      for (const option of PRICE_OPTIONS) {
        if (option.value === null) continue
        if (station.pricePerKwh && station.pricePerKwh <= option.value) out[option.value] = (out[option.value] ?? 0) + 1
      }
    }
    return out
  }, [stations, filters, query])

  const stationsWithDistance = useMemo<StationWithDistance[]>(() => {
    if (!userLocation) return filteredStations

    return filteredStations
      .map((station) => ({
        ...station,
        distanceKm: calculateDistance(
          userLocation.lat,
          userLocation.lng,
          station.coordinates.lat,
          station.coordinates.lng,
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm)
  }, [filteredStations, userLocation])

  return {
    stations,
    filteredStations,
    filters,
    isLoading,
    selectedStation,
    setSelectedStation,
    updateFilter,
    resetFilters,
    activeFilterCount,
    searchQuery,
    setSearchQuery,
    userLocation,
    locate,
    stationsWithDistance,
    cityCounts,
    plugCounts,
    speedCounts,
    nowCounts,
    priceCounts,
  }
}
