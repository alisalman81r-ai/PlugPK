// src/hooks/useRoutePlanner.ts
'use client'

import { useCallback, useMemo, useState } from 'react'

import { resolvePlace, roadRoute } from '@/lib/places'
import { haversineKm, positionOnRoute } from '@/lib/route-corridor'
import { estimateDriveMinutes, getRoadDistanceKm } from '@/lib/route-distances'
import {
  ROAD_WINDING_FACTOR,
  planRoute,
  toPlanVehicle,
  type PlanInput,
  type RoutePlan,
  type RouteVehicle,
} from '@/lib/route-plan'
import { isChargeable } from '@/lib/station-status'
import type { Coordinates, Station } from '@/lib/types'

/** A listed charger near the journey, and how far from it. */
export interface NearbyCharger {
  station: Station
  /** Kilometres from the line of the journey (or from its nearer end, for one beyond it). */
  offRouteKm: number
  /** Kilometres from the start, along the journey. */
  fromStartKm: number
}

/** How many nearby chargers a plan names. */
const NEARBY_COUNT = 5

/**
 * The chargers closest to a journey that the plan does not already stop at,
 * nearest first. Always some, however far: a trip with no charger on its way
 * is exactly the trip that most needs to know where the nearest one is.
 */
function nearbyChargers(
  origin: Coordinates,
  destination: Coordinates,
  totalKm: number,
  stations: readonly Station[],
  used: Set<string>,
): NearbyCharger[] {
  return stations
    .filter((station) => !used.has(station.id))
    .map((station) => {
      const { along, acrossKm } = positionOnRoute(origin, destination, station.coordinates)
      const offRouteKm =
        along < 0 ? haversineKm(origin, station.coordinates) : along > 1 ? haversineKm(destination, station.coordinates) : acrossKm
      return { station, offRouteKm: Math.round(offRouteKm * 10) / 10, fromStartKm: Math.round(Math.min(1, Math.max(0, along)) * totalKm) }
    })
    .sort((a, b) => a.offRouteKm - b.offRouteKm)
    .slice(0, NEARBY_COUNT)
}

/**
 * A planned journey: where, in what, from what charge — and the plan itself.
 *
 * The charge the trip starts on is part of the result, not read back from the
 * slider. The results screen used to reconstruct it as "first stop's arrival
 * + 25", which is how it came to show a number the driver never chose.
 */
export interface PlannedTrip {
  id: string
  origin: string
  destination: string
  totalDistanceKm: number
  estimatedDriveTimeMinutes: number
  totalChargingTimeMinutes: number
  vehicle: RouteVehicle
  startPercent: number
  plan: RoutePlan<Station>
  /** Where the two ends are: from the city table, or found on OpenStreetMap. */
  originCoords: Coordinates
  destinationCoords: Coordinates
  /** Whether the distance is the road's (table or routing service) or an estimate from the straight line. */
  distanceSource: 'road' | 'estimate'
  /** The chargers nearest the journey that the plan does not stop at. */
  nearby: NearbyCharger[]
  /** Stations the driver added as stops by hand, and ones they took off. */
  include: string[]
  exclude: string[]
  /** The road the trip takes ([lng, lat]), when the routing service gave it: the planner stays on it. */
  road?: [number, number][]
  /** The charge level the driver picked at a stop, by station id. */
  chargeTo: Record<string, number>
  /** What each charge level offered at each stop would lead to, by station id. */
  outcomes: Record<string, ChargeOutcome[]>
}

/** What charging to one level at a stop leads to, worked out by planning the trip with it. */
export interface ChargeOutcome {
  level: number
  /** Minutes on the charger to get there. */
  minutes: number | null
  /** Km of driving the charge adds. */
  addsKm: number
  /** Where the car gets to next, and on how much. */
  nextName: string
  nextIsDestination: boolean
  nextArrival: number | null
  /** Whether that arrival keeps the safety margin. */
  safe: boolean
  /** The whole trip still reaches the destination. */
  reaches: boolean
  /** Charging stops and total trip minutes (driving + charging) with this choice. */
  stops: number
  totalMinutes: number
  /** The level the plan itself would choose here (safe, without the driver's pick). */
  best: boolean
}

export interface UseRoutePlannerReturn {
  origin: string
  destination: string
  selectedVehicle: RouteVehicle | null
  batteryPercent: number
  setOrigin: (value: string) => void
  setDestination: (value: string) => void
  setSelectedVehicle: (value: RouteVehicle | null) => void
  setBatteryPercent: (value: number) => void
  swapLocations: () => void

  plannedRoute: PlannedTrip | null
  isCalculating: boolean
  hasCalculated: boolean
  error: string | null
  canCalculate: boolean

  calculateRoute: () => Promise<void>
  /** Make a station a stop on the planned route (picked on the map). */
  addStop: (stationId: string) => void
  /** Take a station off the planned route, whether the driver or the plan chose it. */
  removeStop: (stationId: string) => void
  /** Pick how much to charge at a stop. */
  chooseCharge: (stationId: string, level: number) => void
  /** Re-plan the same trip leaving on a different charge. */
  replanFrom: (startPercent: number) => void
  resetRoute: () => void
  saveRoute: () => void
  /** Back to unsaved, when the account refused the save. */
  unsaveRoute: () => void
  isSaved: boolean
}

/** What a trip is planned from: everything but the plan. */
type TripInput = Pick<
  PlannedTrip,
  | 'origin'
  | 'destination'
  | 'originCoords'
  | 'destinationCoords'
  | 'totalDistanceKm'
  | 'distanceSource'
  | 'vehicle'
  | 'startPercent'
  | 'include'
  | 'exclude'
  | 'chargeTo'
  | 'road'
>

/** Plans a trip and wraps it with what the screens show. */
function buildTrip(stations: readonly Station[], input: TripInput): PlannedTrip {
  // Never plan a stop at a charger that is not open yet or reported out of
  // service; both still show on the map, labelled.
  const usable = stations.filter(isChargeable)
  const base: PlanInput<Station> = {
    origin: input.originCoords,
    destination: input.destinationCoords,
    originName: input.origin,
    destinationName: input.destination,
    totalDistanceKm: input.totalDistanceKm,
    vehicle: toPlanVehicle(input.vehicle),
    startPercent: input.startPercent,
    stations: usable,
    include: input.include,
    exclude: input.exclude,
    chargeTo: input.chargeTo,
    road: input.road,
  }
  const plan = planRoute(base)
  const driveMinutes = estimateDriveMinutes(input.totalDistanceKm)
  const kmPerPercent = plan.usableRangeKm / 100

  /*
    Each level offered at each stop, played out: the trip planned again with
    that level picked, keeping every other choice. A few dozen plans of a
    hundred-odd chargers each, which is nothing. The recommended level is the
    one the plan picks itself when the driver has not chosen here.
  */
  const outcomes: Record<string, ChargeOutcome[]> = {}
  for (const stop of plan.stops) {
    const list = stop.options.map((level): ChargeOutcome => {
      const alt = planRoute({ ...base, chargeTo: { ...input.chargeTo, [stop.station.id]: level } })
      const at = alt.stops.findIndex((s) => s.station.id === stop.station.id)
      const here = at >= 0 ? alt.stops[at] : undefined
      const leg = at >= 0 ? alt.legs[at + 1] : undefined
      const nextIsDestination = !alt.stops[at + 1]
      const nextArrival = leg ? leg.endPercent : nextIsDestination ? alt.arrivalPercent : null
      const reaches = alt.status === 'ok'
      const margin = nextIsDestination ? alt.arriveMin : alt.stopMin
      return {
        level,
        minutes: here?.chargingTimeMinutes ?? null,
        addsKm: Math.round((level - stop.arrivalBatteryPercent) * kmPerPercent),
        nextName: leg?.to ?? input.destination,
        nextIsDestination,
        nextArrival,
        safe: reaches && nextArrival !== null && nextArrival >= margin,
        reaches,
        stops: alt.stops.length,
        totalMinutes: driveMinutes + alt.totalChargingMinutes,
        best: false,
      }
    })
    const { [stop.station.id]: _mine, ...others } = input.chargeTo
    const own = planRoute({ ...base, chargeTo: others }).stops.find((s) => s.station.id === stop.station.id)
    const recommended = list.find((o) => o.level === (own?.departureBatteryPercent ?? stop.departureBatteryPercent))
    if (recommended) recommended.best = true
    outcomes[stop.station.id] = list
  }

  return {
    ...input,
    outcomes,
    id: `route-${input.origin.toLowerCase()}-${input.destination.toLowerCase()}`,
    estimatedDriveTimeMinutes: estimateDriveMinutes(input.totalDistanceKm),
    totalChargingTimeMinutes: plan.totalChargingMinutes,
    plan,
    nearby: nearbyChargers(
      input.originCoords,
      input.destinationCoords,
      input.totalDistanceKm,
      usable,
      new Set(plan.stops.map((stop) => stop.station.id)),
    ),
  }
}

/**
 * The planner's state, around the pure planRoute in lib/route-plan.ts.
 *
 * Everything that decides a number lives there — this hook only holds the
 * form, resolves the two places, and keeps the result. It used to do the
 * planning inline, from six fixture stations, with a stop count chosen from
 * the distance alone and a flat 25% per leg; see route-plan.ts for what that
 * got wrong and what replaced it.
 *
 * `stations` is every listing the map shows (database stations plus approved
 * businesses), loaded by the /routes server page.
 */
export function useRoutePlanner(stations: readonly Station[]): UseRoutePlannerReturn {
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [selectedVehicle, setSelectedVehicle] = useState<RouteVehicle | null>(null)
  const [batteryPercent, setBatteryPercent] = useState(80)

  const [plannedRoute, setPlannedRoute] = useState<PlannedTrip | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [hasCalculated, setHasCalculated] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isSaved, setIsSaved] = useState(false)

  const canCalculate = useMemo(
    () => origin.trim() !== '' && destination.trim() !== '' && selectedVehicle !== null,
    [origin, destination, selectedVehicle],
  )

  const swapLocations = useCallback(() => {
    setOrigin(destination)
    setDestination(origin)
  }, [origin, destination])

  const calculateRoute = useCallback(async () => {
    if (!origin.trim() || !destination.trim()) {
      setError('Enter both a starting point and a destination.')
      return
    }
    if (!selectedVehicle) {
      setError('Select your EV so we can size the charging stops.')
      return
    }

    setError(null)
    setIsCalculating(true)

    /*
      Both ends, anywhere in Pakistan: the city table first, then
      OpenStreetMap (a picked suggestion is already remembered; a typed name is
      looked up now).
    */
    const from = origin.trim()
    const to = destination.trim()
    const [a, b] = await Promise.all([resolvePlace(from), resolvePlace(to)])
    if (!a || !b) {
      setError(`We could not find "${!a ? from : to}" in Pakistan. Pick a place from the suggestions, or try a nearby town.`)
      setIsCalculating(false)
      return
    }
    if (haversineKm(a, b) < 1) {
      setError('Pick two different places to plan a journey between.')
      setIsCalculating(false)
      return
    }

    /*
      The road distance: the planner's own table for the corridors it knows,
      otherwise the road the routing service finds, otherwise the straight
      line stretched by the usual winding — and said so.
    */
    // The road itself is always asked for now: the planner finds its chargers
    // along it, not along the straight line.
    const tabled = getRoadDistanceKm(from, to)
    const routedRoad = await roadRoute(a, b)
    const routed = routedRoad?.distanceKm ?? null
    const totalDistanceKm = tabled ?? routed ?? Math.round(haversineKm(a, b) * ROAD_WINDING_FACTOR)

    setPlannedRoute(
      buildTrip(stations, {
        origin: from,
        destination: to,
        originCoords: a,
        destinationCoords: b,
        totalDistanceKm,
        distanceSource: tabled !== null || routed !== null ? 'road' : 'estimate',
        road: routedRoad?.coordinates,
        vehicle: selectedVehicle,
        startPercent: batteryPercent,
        include: [],
        exclude: [],
        chargeTo: {},
      }),
    )

    setIsSaved(false)
    setIsCalculating(false)
    setHasCalculated(true)
  }, [origin, destination, selectedVehicle, batteryPercent, stations])

  /*
    A stop added or removed on the map re-plans the same trip at once: same
    places, distance, car and charge, with the driver's choices applied. A
    station taken off that the driver had added is simply un-added.
  */
  const addStop = useCallback(
    (stationId: string) => {
      setPlannedRoute((trip) =>
        trip
          ? buildTrip(stations, {
              ...trip,
              include: [...new Set([...trip.include, stationId])],
              exclude: trip.exclude.filter((id) => id !== stationId),
            })
          : trip,
      )
      setIsSaved(false)
    },
    [stations],
  )
  const removeStop = useCallback(
    (stationId: string) => {
      setPlannedRoute((trip) =>
        trip
          ? buildTrip(stations, {
              ...trip,
              include: trip.include.filter((id) => id !== stationId),
              exclude: trip.include.includes(stationId) ? trip.exclude : [...new Set([...trip.exclude, stationId])],
            })
          : trip,
      )
      setIsSaved(false)
    },
    [stations],
  )

  const chooseCharge = useCallback(
    (stationId: string, level: number) => {
      setPlannedRoute((trip) => (trip ? buildTrip(stations, { ...trip, chargeTo: { ...trip.chargeTo, [stationId]: level } }) : trip))
      setIsSaved(false)
    },
    [stations],
  )

  const replanFrom = useCallback(
    (startPercent: number) => {
      setBatteryPercent(startPercent)
      setPlannedRoute((trip) => (trip ? buildTrip(stations, { ...trip, startPercent, chargeTo: {} }) : trip))
      setIsSaved(false)
    },
    [stations],
  )

  const resetRoute = useCallback(() => {
    setPlannedRoute(null)
    setHasCalculated(false)
    setIsSaved(false)
    setError(null)
  }, [])

  const saveRoute = useCallback(() => {
    setIsSaved(true)
  }, [])

  const unsaveRoute = useCallback(() => {
    setIsSaved(false)
  }, [])

  return {
    origin,
    destination,
    selectedVehicle,
    batteryPercent,
    setOrigin,
    setDestination,
    setSelectedVehicle,
    setBatteryPercent,
    swapLocations,
    plannedRoute,
    isCalculating,
    hasCalculated,
    error,
    canCalculate,
    calculateRoute,
    addStop,
    removeStop,
    chooseCharge,
    replanFrom,
    resetRoute,
    saveRoute,
    unsaveRoute,
    isSaved,
  }
}
