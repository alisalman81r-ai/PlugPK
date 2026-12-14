// src/lib/places.ts
'use client'

import { getCityCoordinates } from '@/lib/city-coordinates'
import { reverseGeocode } from '@/lib/geocode-actions'
import type { Coordinates } from '@/lib/types'

/**
 * Where a place the driver typed is, for the route planner.
 *
 * The built-in table (city-coordinates.ts) answers at once for the main
 * cities. Anything else — Daska, a village, a tehsil town — is found through
 * /api/places (OpenStreetMap), and remembered here for the rest of the visit,
 * so the map can mark it and the planner can plan it without asking again.
 */

export interface Place {
  name: string
  /** "Sialkot District, Punjab": tells two places of one name apart. */
  detail: string
  lat: number
  lng: number
}

const remembered = new Map<string, Coordinates>()
const key = (name: string) => name.trim().toLowerCase()

/** Note where a picked suggestion is. */
export function rememberPlace(place: Pick<Place, 'name' | 'lat' | 'lng'>): void {
  remembered.set(key(place.name), { lat: place.lat, lng: place.lng })
}

/**
 * A spot the driver chose by position rather than by name — their current
 * location, or a pin dropped on the map — carries its coordinates in its name:
 * "Gulberg III, Lahore (31.51234, 74.34567)". The name is all the planner, the
 * map and a shared ?from= link pass around, so this keeps the exact point
 * wherever the name goes, on any device, with nothing to look up.
 */
const AT_COORDS = /\((-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)\)\s*$/

/** The name for a chosen spot: a readable label, then its position. */
export function nameAtPosition(label: string, lat: number, lng: number): string {
  return `${label.trim() || 'Pinned location'} (${lat.toFixed(5)}, ${lng.toFixed(5)})`
}

/** The position written into a name by nameAtPosition, if there is one. */
export function positionInName(name: string): Coordinates | null {
  const match = AT_COORDS.exec(name)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null
}

/** A place's position if it is known without asking: a position in its name, the city table, then what this visit has found. */
export function lookupPlace(name: string): Coordinates | null {
  if (!name.trim()) return null
  return positionInName(name) ?? getCityCoordinates(name) ?? remembered.get(key(name)) ?? null
}

/**
 * A chosen spot as a place name the planner can use: "Gulberg III, Lahore
 * (31.51234, 74.34567)". The words come from the address service and are only
 * a label; the position is what is planned from. If the lookup fails the
 * label is the fallback, and the spot still works.
 */
export async function nameForPosition(lat: number, lng: number, fallback: string): Promise<string> {
  let label = fallback
  try {
    const found = await reverseGeocode(lat, lng)
    if (found.ok) {
      // The area (last part of the street line) and the city, which is what
      // reads as "where" in a field this narrow.
      const area = found.address?.split(',').map((part) => part.trim()).filter(Boolean).pop()
      const words = [area, found.city].filter((part): part is string => Boolean(part))
      if (words.length > 0) label = [...new Set(words)].join(', ').slice(0, 48)
    }
  } catch {
    // keep the fallback
  }
  return nameAtPosition(label, lat, lng)
}

/** Places matching what has been typed, from OpenStreetMap. Empty on any failure. */
export async function searchPlaces(query: string, signal?: AbortSignal, limit = 6): Promise<Place[]> {
  if (query.trim().length < 2) return []
  try {
    const res = await fetch(`/api/places?q=${encodeURIComponent(query.trim())}&limit=${limit}`, { signal })
    if (!res.ok) return []
    const data = (await res.json()) as { places?: Place[] }
    return data.places ?? []
  } catch {
    return []
  }
}

/** A typed name's position: known already, or the best OpenStreetMap match (remembered). */
export async function resolvePlace(name: string): Promise<Coordinates | null> {
  const known = lookupPlace(name)
  if (known) return known
  const [best] = await searchPlaces(name, undefined, 1)
  if (!best) return null
  remembered.set(key(name), { lat: best.lat, lng: best.lng })
  return { lat: best.lat, lng: best.lng }
}

/**
 * The road between two points, from the routing service behind
 * /api/route-geometry: its length and its shape ([lng, lat] points), which the
 * planner uses to find the chargers actually on it. Null when it cannot be had.
 */
export async function roadRoute(a: Coordinates, b: Coordinates): Promise<{ distanceKm: number; coordinates: [number, number][] } | null> {
  try {
    const c = `${a.lng.toFixed(5)},${a.lat.toFixed(5)};${b.lng.toFixed(5)},${b.lat.toFixed(5)}`
    const res = await fetch(`/api/route-geometry?c=${encodeURIComponent(c)}`)
    if (!res.ok) return null
    const data = (await res.json()) as { distanceKm?: number; coordinates?: [number, number][] }
    if (!data.distanceKm || data.distanceKm <= 0 || !data.coordinates || data.coordinates.length < 2) return null
    return { distanceKm: data.distanceKm, coordinates: data.coordinates }
  } catch {
    return null
  }
}
