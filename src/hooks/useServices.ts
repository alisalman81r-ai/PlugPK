// src/hooks/useServices.ts
'use client'

import { useMemo, useState } from 'react'

import { profileSearchText, servesCity } from '@/lib/service-profile'
import type { EVService, ServiceCategory } from '@/lib/types'

/** Ratings are not offered: services have no reviews behind them. */
export type ServiceSort = 'name' | 'city'

export interface UseServicesReturn {
  services: EVService[]
  filteredServices: EVService[]
  isLoading: boolean
  selectedCategory: ServiceCategory | 'all'
  setSelectedCategory: (category: ServiceCategory | 'all') => void
  searchQuery: string
  setSearchQuery: (query: string) => void
  selectedCity: string
  setSelectedCity: (city: string) => void
  sortBy: ServiceSort
  setSortBy: (sort: ServiceSort) => void
  totalCount: number
  categoryCount: Record<string, number>
}

export interface UseServicesOptions {
  /** Seeds from the URL so the hero's search form actually drives results. */
  initialQuery?: string
  initialCity?: string
  /**
   * The directory to filter, read from the database by the page above.
   *
   * This used to be MOCK_SERVICES, hardcoded here. That meant the /services
   * listing showed a fixed twelve rows while /services/[category] and every
   * detail page read the real table — so approving a service in the admin made
   * it appear on its category page and never on the main directory. Passing the
   * data in is what connects this page to the database at all.
   *
   * Required now. It fell back to MOCK_SERVICES when omitted, which is how a
   * caller that forgot to pass the data would quietly show twelve invented
   * listings instead of an obviously empty page.
   */
  services: EVService[]
}

export function useServices(options: UseServicesOptions): UseServicesReturn {
  const [selectedCategory, setSelectedCategory] = useState<ServiceCategory | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState(options.initialQuery ?? '')
  const [selectedCity, setSelectedCity] = useState(options.initialCity ?? 'all')
  const [sortBy, setSortBy] = useState<ServiceSort>('name')
  /**
   * Filtering happens locally and synchronously, so there is nothing to wait
   * for. This previously flashed a 300ms skeleton on every keystroke and
   * every filter change, which read as lag rather than as feedback.
   *
   * The flag stays in the return type: when this becomes a real fetch, set it
   * around the request and no consuming component needs to change.
   */
  const isLoading = false

  const services = options.services

  /** Counts come from the unfiltered list so tab badges never change. */
  const categoryCount = useMemo(() => {
    const counts: Record<string, number> = { all: services.length }
    for (const service of services) {
      counts[service.category] = (counts[service.category] ?? 0) + 1
    }
    return counts
  }, [services])

  const filteredServices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()

    const matched = services.filter((service) => {
      if (selectedCategory !== 'all' && service.category !== selectedCategory) return false
      // A provider that covers the city (or the whole country) counts too.
      if (!servesCity(service, selectedCity)) return false

      if (query.length > 0) {
        const haystack = [
          service.name,
          service.description,
          service.address.city,
          service.address.area,
          service.address.province,
          service.brands ?? '',
          profileSearchText(service.profile),
        ]
          .join(' ')
          .toLowerCase()
        if (!haystack.includes(query)) return false
      }

      return true
    })

    const sorted = [...matched]
    switch (sortBy) {
      case 'city':
        return sorted.sort(
          (a, b) => a.address.city.localeCompare(b.address.city) || a.name.localeCompare(b.name),
        )
      case 'name':
      default:
        return sorted.sort((a, b) => a.name.localeCompare(b.name))
    }
  }, [services, selectedCategory, selectedCity, searchQuery, sortBy])

  return {
    services,
    filteredServices,
    isLoading,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    selectedCity,
    setSelectedCity,
    sortBy,
    setSortBy,
    totalCount: services.length,
    categoryCount,
  }
}
