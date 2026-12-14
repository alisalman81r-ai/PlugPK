// src/lib/route-plan.ts

/**
 * The charging plan for one journey, as a pure function.
 *
 * ── Why this replaced what was in useRoutePlanner ─────────────────────
 *
 * The old planner decided how many stops a trip needed from its length alone
 * (one under 300 km, a stop every 350 km after that), knocked a flat 25% off
 * the battery per leg whatever the car or the gap, never checked the final leg,
 * clamped every charge to 20–45 minutes at no less than 20 kW, and printed a
 * hard-coded "~45%" on arrival. So a 301 km city car "made" Karachi to
 * Islamabad with no stops, and an AC-only car was told it would fast-charge.
 *
 * This walks the journey the way a driver would: how far does the battery I
 * have actually take me, is there a charger I can use before it runs out, and
 * how long will I stand there. Every number it returns comes from the car's
 * own figures, the listed chargers and the charge-time model in
 * charging-time.ts. When the answer is "you can't do this on what is listed",
 * it says so instead of inventing a stop.
 *
 * No React and no database, so the arithmetic can be read and tested on its
 * own — see the scratch tests run against it before it shipped.
 */

import { estimateCharge } from '@/lib/charging-time'
import { positionOnRoute, stationsAlongRoute } from '@/lib/route-corridor'
import type { ConnectorType, Coordinates, EVModel } from '@/lib/types'

// ─── Assumptions, stated once ───────────────────────────────────────

/**
 * Rated range to motorway range.
 *
 * A catalogue range is a test-cycle figure (WLTP, NEDC, and for many Chinese
 * imports the even kinder CLTC). Sustained 100–120 km/h on the M-2 or N-5, with
 * the air-conditioning running through a Pakistani summer, costs a real car
 * somewhere between a tenth and a quarter of that. 0.85 is the cautious middle
 * of that band — a plan that leaves a driver with charge to spare is a better
 * failure than one that strands them.
 */
export const RANGE_DERATE = 0.85

/** The old single reserve; kept for anything that still reads it. The plan uses STOP_MIN_PERCENT and ARRIVE_MIN_PERCENT. */
export const RESERVE_PERCENT = 10

/**
 * The safety margins every trip is planned with.
 *
 * STOP_MIN is the least charge the plan arrives at a charger with: if that
 * charger is busy or broken, there is still enough to reach another.
 * ARRIVE_MIN is the least it arrives at the destination with: arriving on
 * 10% leaves nothing for driving about once there, or for finding a charger
 * in a town you do not know.
 */
export const STOP_MIN_PERCENT = 25
export const ARRIVE_MIN_PERCENT = 40

/**
 * Below this the plan will still drive, only when there is no other way (a
 * trip started on a low battery), and says so in red. Lower is not a plan.
 */
export const HARD_FLOOR_PERCENT = 5

/**
 * The three charge levels offered at a stop, from what the car arrives with:
 * a short top-up, the usual, and a long one. On 11%: 50, 70, 90. On 55%: 70,
 * 80, 100. Never a level the car is already at or within 10 of.
 */
export function chargeOptions(arrival: number): number[] {
  const low = Math.max(50, Math.ceil((arrival + 10) / 10) * 10)
  if (low >= 100) return [100]
  const high = Math.min(100, low + 40)
  const mid = Math.floor((low + high) / 2 / 10) * 10
  return [...new Set([low, mid, high])].filter((level) => level > arrival)
}

/** The options at a stop with the level it actually charges to in place of the nearest one. */
function withChosen(options: number[], chosen: number): number[] {
  if (options.includes(chosen)) return options
  let nearest = 0
  options.forEach((level, i) => {
    if (Math.abs(level - chosen) < Math.abs(options[nearest]! - chosen)) nearest = i
  })
  const next = [...options]
  next[nearest] = chosen
  return [...new Set(next)].sort((a, b) => a - b)
}

/**
 * What a stop charges to.
 *
 * Past 80% a DC charge slows sharply (see dcTaper in charging-time.ts), so the
 * last fifth can take as long as everything before it. Stopping at 80 and
 * charging again later is nearly always faster. The plan only goes to 100 when
 * the next gap is longer than 80% can cover.
 */
export const TARGET_PERCENT = 80

/**
 * The shortest gap between two stops the plan will choose.
 *
 * Without it, the greedy pick below can stop a few kilometres after the last
 * charge just because that charger is the furthest one "in reach".
 */
export const MIN_STOP_GAP_KM = 40

/** Sockets that are DC — the car's own charger is bypassed on these. */
const DC_CONNECTORS: readonly ConnectorType[] = ['CCS2', 'CHAdeMO', 'GBT']

// ─── Inputs ─────────────────────────────────────────────────────────

export interface PlanVehicle {
  /** Rated range in km, as the catalogue publishes it. */
  rangeKm: number
  /** Usable battery, kWh. */
  batteryKwh: number
  /** Peak DC the car accepts. Null when the car cannot DC-charge (or no figure). */
  dcKw: number | null
  /** Onboard AC charger limit. Null when the catalogue has no figure. */
  acKw: number | null
  /**
   * The car's sockets. Empty when the catalogue does not say, in which case a
   * charger is offered on the common Pakistani pairing (CCS2 / Type 2) and the
   * stop is marked as unconfirmed.
   */
  connectorTypes: ConnectorType[]
}

export interface PlanConnector {
  type: ConnectorType
  maxPowerKw: number
}

export interface PlanStation {
  id: string
  name: string
  coordinates: Coordinates
  connectors: PlanConnector[]
}

export interface PlanInput<T extends PlanStation> {
  origin: Coordinates
  destination: Coordinates
  originName: string
  destinationName: string
  /** Road distance for the whole trip, km. */
  totalDistanceKm: number
  vehicle: PlanVehicle
  /** State of charge on departure, 0–100. */
  startPercent: number
  stations: readonly T[]
  /**
   * Stations the driver added to the route by hand: the plan stops at each of
   * them, in road order, and adds its own stops only where one is out of reach.
   */
  include?: readonly string[]
  /** Stations the driver took off the route: never chosen as a stop. */
  exclude?: readonly string[]
  /** The charge the driver chose at a stop, by station id (one of its options). */
  chargeTo?: Readonly<Record<string, number>>
  /**
   * The road the trip takes, as [lng, lat] points from the routing service.
   * With it, only chargers close to that road are considered, at their real
   * place along it and with the detour to reach them counted. Without it (the
   * routing service could not be reached), the old straight-line corridor.
   */
  road?: readonly [number, number][]
}

// ─── Outputs ────────────────────────────────────────────────────────

export interface PlanStop<T extends PlanStation> {
  order: number
  station: T
  /** Road km from the previous stop (or the start). */
  distanceFromPreviousKm: number
  arrivalBatteryPercent: number
  departureBatteryPercent: number
  /** Minutes on the charger, from estimateCharge. Null if it could not be estimated. */
  chargingTimeMinutes: number | null
  /** The power the estimate assumed, and on which kind of socket. */
  chargeKw: number
  mode: 'dc' | 'ac'
  /**
   * Something the driver should know about this stop — that the car cannot
   * DC-charge here, or that we could not confirm its socket fits.
   */
  note: string | null
  /** The charge levels the driver can pick here (chargeOptions), the chosen one among them. */
  options: number[]
  /** The driver picked this stop's charge level, rather than the plan. */
  chosenByDriver: boolean
  /** The car gets here below the safety mode's stopMin: only a low start forced it. */
  lowArrival: boolean
}

export interface PlanLeg {
  from: string
  to: string
  km: number
  startPercent: number
  endPercent: number
}

export type PlanStatus = 'ok' | 'unreachable'

export interface RoutePlan<T extends PlanStation> {
  status: PlanStatus
  /** Why the trip cannot be done on what is listed. Set when unreachable. */
  reason: string | null
  stops: PlanStop<T>[]
  legs: PlanLeg[]
  /** Charge left on arrival. Null when the destination is not reached. */
  arrivalPercent: number | null
  totalChargingMinutes: number
  /** Things that do not block the trip but that a driver should read. */
  warnings: string[]
  /** How far the car is assumed to go on a full battery, after the derate. */
  usableRangeKm: number
  /** The two safety margins the plan keeps (STOP_MIN_PERCENT, ARRIVE_MIN_PERCENT). */
  stopMin: number
  arriveMin: number
}

// ─── Charger fit ────────────────────────────────────────────────────

interface Fit {
  mode: 'dc' | 'ac'
  /** Charger power on the socket chosen. */
  chargerKw: number
  /** What the car accepts in that mode, or null when unknown. */
  carLimitKw: number | null
  note: string | null
}

/**
 * The best socket this car can use at this station, or null if none fits.
 *
 * DC first when the car takes DC and the station has a DC socket the car
 * matches. Otherwise AC, through the car's onboard charger. A station with
 * only DC sockets the car cannot use is no stop at all.
 */
export function bestFit(vehicle: PlanVehicle, connectors: readonly PlanConnector[]): Fit | null {
  const known = vehicle.connectorTypes.length > 0
  const carHas = (type: ConnectorType): boolean =>
    known ? vehicle.connectorTypes.includes(type) : type === 'CCS2' || type === 'Type2'

  const dc = connectors.filter((c) => DC_CONNECTORS.includes(c.type) && c.maxPowerKw > 0)
  const ac = connectors.filter((c) => !DC_CONNECTORS.includes(c.type) && c.maxPowerKw > 0)

  const unconfirmed = known ? null : 'We do not have this car’s socket type, so check the plug fits.'

  if (vehicle.dcKw !== null && vehicle.dcKw > 0) {
    const carDc = vehicle.dcKw
    const usable = dc.filter((c) => carHas(c.type))
    if (usable.length > 0) {
      const top = usable.reduce((a, b) =>
        Math.min(b.maxPowerKw, carDc) > Math.min(a.maxPowerKw, carDc) ? b : a,
      )
      return { mode: 'dc', chargerKw: top.maxPowerKw, carLimitKw: carDc, note: unconfirmed }
    }
  }

  const usableAc = ac.filter((c) => carHas(c.type))
  if (usableAc.length === 0) return null

  const top = usableAc.reduce((a, b) => (b.maxPowerKw > a.maxPowerKw ? b : a))
  const hasDc = dc.length > 0
  const note =
    hasDc && (vehicle.dcKw === null || vehicle.dcKw <= 0)
      ? 'Your car cannot DC fast-charge, so this stop uses the AC socket.'
      : hasDc
        ? 'The DC socket here does not fit your car, so this stop uses the AC socket.'
        : unconfirmed
  return { mode: 'ac', chargerKw: top.maxPowerKw, carLimitKw: vehicle.acKw, note }
}

// ─── The plan ───────────────────────────────────────────────────────

interface Candidate<T> {
  station: T
  /** Road km from the start to the point beside the station. */
  atKm: number
  /** Km from the road to the station, one way: driven there and back again. */
  detourKm: number
  fit: Fit
}

/** A charger counts as on the way when it is this close to the road, km. */
export const ROAD_CORRIDOR_KM = 15

/**
 * Where a point sits against a road: how far along it (km from the start) is
 * the nearest place on the road, and how far off the road the point is.
 * A local flat projection, exact enough at these distances.
 */
export function placeOnRoad(road: readonly [number, number][], point: Coordinates): { alongKm: number; offKm: number; roadKm: number } {
  const kx = 111.32 * Math.cos((point.lat * Math.PI) / 180)
  const ky = 110.57
  const px = point.lng * kx
  const py = point.lat * ky
  let walked = 0
  let best = { alongKm: 0, offKm: Infinity }
  for (let i = 1; i < road.length; i++) {
    const [lng1, lat1] = road[i - 1]!
    const [lng2, lat2] = road[i]!
    const ax = lng1 * kx
    const ay = lat1 * ky
    const dx = lng2 * kx - ax
    const dy = lat2 * ky - ay
    const len2 = dx * dx + dy * dy
    const len = Math.sqrt(len2)
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0
    const off = Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
    if (off < best.offKm) best = { alongKm: walked + t * len, offKm: off }
    walked += len
  }
  return { ...best, roadKm: walked }
}

const round = (n: number) => Math.round(n)

export function planRoute<T extends PlanStation>(input: PlanInput<T>): RoutePlan<T> {
  const { vehicle, totalDistanceKm, originName, destinationName } = input
  const usableRangeKm = vehicle.rangeKm * RANGE_DERATE
  const kmPerPercent = usableRangeKm / 100
  const start = Math.min(100, Math.max(0, input.startPercent))
  const stopMin = STOP_MIN_PERCENT
  const arriveMin = ARRIVE_MIN_PERCENT
  const chargeTo = input.chargeTo ?? {}
  const included = new Set(input.include ?? [])
  const excluded = new Set(input.exclude ?? [])

  const warnings: string[] = []
  const stops: PlanStop<T>[] = []
  const legs: PlanLeg[] = []

  const fail = (reason: string): RoutePlan<T> => ({
    status: 'unreachable',
    reason,
    stops,
    legs,
    arrivalPercent: null,
    totalChargingMinutes: sumMinutes(stops),
    warnings,
    usableRangeKm: round(usableRangeKm),
    stopMin,
    arriveMin,
  })

  if (!(kmPerPercent > 0) || !(totalDistanceKm > 0)) {
    return fail('We do not have a range for this car, so we cannot plan its charging.')
  }

  /*
    Every listed charger the car can use, placed on the journey. The corridor
    test (route-corridor.ts) keeps out anything behind the start, past the
    destination or too far to the side to be "on the way". Road km along the
    journey are approximated as the fraction along the straight line times the
    road distance.

    The sideways distance is deliberately NOT added as a detour. The road
    distance already includes the road's own bends, and a charger 80 km off the
    straight line is very often ON the road — the M-2 swings that far west
    through Bhera. Counting it there and back made every motorway service
    area look out of reach. The cost is that a charger genuinely off the road
    is undercounted by its detour, which the 10% reserve is there to absorb.
  */
  /*
    With the road (the usual case): only chargers within ROAD_CORRIDOR_KM of
    it, placed where they sit along it, with the drive off the road and back
    counted. A charger in another town, well off the road, is no longer "on
    the way" just because it is near the straight line: that is how a
    Faisalabad to Islamabad trip was sent through Gujrat. Road km are scaled
    to the trip's own distance, which may come from the distance table.
  */
  const road = input.road && input.road.length > 1 ? input.road : null
  const placed = road
    ? input.stations.flatMap((station) => {
        const { alongKm, offKm, roadKm } = placeOnRoad(road, station.coordinates)
        const along = roadKm > 0 ? alongKm / roadKm : 0
        if (offKm > ROAD_CORRIDOR_KM || along < 0.05 || along > 0.95) return []
        return [{ item: station, along, detourKm: offKm }]
      })
    : stationsAlongRoute(input.origin, input.destination, input.stations, (station) => station.coordinates).map((c) => ({
        item: c.item,
        along: c.along,
        detourKm: 0,
      }))
  const candidates: Candidate<T>[] = placed
    .map((c) => {
      const fit = bestFit(vehicle, c.item.connectors)
      return fit ? { station: c.item, atKm: c.along * totalDistanceKm, detourKm: c.detourKm, fit } : null
    })
    .filter((c): c is Candidate<T> => c !== null)
    .filter((c) => !excluded.has(c.station.id) || included.has(c.station.id))
    .sort((a, b) => a.atKm - b.atKm)

  /*
    The driver's own stops. Placed on the journey the same way, but without
    the corridor test: they chose it, so it is on their way. One behind the
    start or past the destination cannot be driven to in order, and one with
    no socket the car takes cannot charge it; both are said, not planned.
  */
  const required: Candidate<T>[] = []
  for (const station of input.stations) {
    if (!included.has(station.id)) continue
    const onRoad = road ? placeOnRoad(road, station.coordinates) : null
    const along = onRoad
      ? onRoad.roadKm > 0
        ? onRoad.alongKm / onRoad.roadKm
        : 0
      : positionOnRoute(input.origin, input.destination, station.coordinates).along
    const fit = bestFit(vehicle, station.connectors)
    if (!fit) {
      warnings.push(`${station.name} has no socket your car can charge from, so it is not a stop.`)
      continue
    }
    if (along <= 0 || along >= 1) {
      warnings.push(`${station.name} is not between ${originName} and ${destinationName}, so it is not a stop.`)
      continue
    }
    required.push({ station, atKm: along * totalDistanceKm, detourKm: onRoad?.offKm ?? 0, fit })
  }
  required.sort((a, b) => a.atKm - b.atKm)

  let soc = start
  // A leg driven into the safety margin (a low start), and the stop it goes to.
  let lowLeg = false
  let forced: Candidate<T> | undefined
  let positionKm = 0
  // The detour back to the road from the stop the car is at (0 at the start).
  let detourHere = 0
  /** Km driven from where the car is to a charger: back to the road, along it, and off it again. */
  const legTo = (c: Candidate<T>) => c.atKm - positionKm + c.detourKm + detourHere
  let fromLabel = originName
  // A stop bumped to 100% once to bridge a gap is not bumped again.
  let bumped = false

  for (let guard = 0; guard < 50; guard += 1) {
    const toDestinationKm = totalDistanceKm - positionKm + detourHere
    const needPercent = toDestinationKm / kmPerPercent
    // The next stop the driver asked for, if any is still ahead.
    const mustStop = required.find((c) => c.atKm > positionKm + 0.5)

    // ── The rest of the trip fits in the battery, with the reserve kept.
    if (!mustStop && soc - needPercent >= arriveMin) {
      const arrival = soc - needPercent
      legs.push({ from: fromLabel, to: destinationName, km: round(toDestinationKm), startPercent: round(soc), endPercent: round(arrival) })
      return {
        status: 'ok',
        reason: null,
        stops,
        legs,
        arrivalPercent: round(arrival),
        totalChargingMinutes: sumMinutes(stops),
        warnings,
        usableRangeKm: round(usableRangeKm),
        stopMin,
        arriveMin,
      }
    }

    // ── It does not. Find the furthest usable charger in reach.
    const reachKm = (soc - stopMin) * kmPerPercent
    // A stop the driver asked for, in reach, is the next stop. Out of reach,
    // the plan finds one of its own before it, as it would before the end.
    const mustReach = mustStop !== undefined && legTo(mustStop) <= reachKm
    const inReach = mustReach
      ? []
      : candidates.filter((c) => {
          if (c.atKm < positionKm + MIN_STOP_GAP_KM) return false
          if (mustStop && c.atKm >= mustStop.atKm) return false
          return legTo(c) <= reachKm
        })
    let next = forced ?? (mustReach ? mustStop : inReach[inReach.length - 1])

    /*
      A hop that barely moves the car is a worse plan than a fuller charge at
      the stop before. If the furthest charger in reach is less than a quarter of
      a full battery away, and charging the last stop to 100% would get further
      (to the destination or to a later charger), prefer that — the bump below
      does it. Without this, a Multan stop at 80% was followed by a second stop
      41 km later.
    */
    const lastStop = stops[stops.length - 1]
    if (next && !forced && !mustReach && lastStop && !lastStop.chosenByDriver && !bumped && lastStop.departureBatteryPercent < 100) {
      const nextAtKm = next.atKm
      const hop = legTo(next)
      const fullReachKm = (100 - stopMin) * kmPerPercent
      const fullGetsFurther =
        toDestinationKm <= fullReachKm ||
        candidates.some((c) => c.atKm > nextAtKm && legTo(c) <= fullReachKm)
      if (hop < usableRangeKm / 4 && fullGetsFurther) next = undefined
    }

    if (!next) {
      // A previous stop charged only to 80%: try once more as if it went to
      // 100%, which is what a driver facing a long gap would do.
      const last = stops[stops.length - 1]
      // Never over a level the driver picked: their choice stands, and the plan
      // adds a stop or says it is not enough instead.
      if (last && !last.chosenByDriver && !bumped && last.departureBatteryPercent < 100) {
        bumped = true
        const extra = recharge(vehicle, last.arrivalBatteryPercent, 100, last)
        last.departureBatteryPercent = 100
        last.chargingTimeMinutes = extra
        last.options = withChosen(last.options, 100)
        soc = 100
        warnings.push(`Charge to 100% at ${last.station.name}: from there an 80% charge would not reach the next charger, or only one a short hop away.`)
        continue
      }

      /*
        Nothing in reach with the safety margin kept. Before giving up, look
        again down to the hard floor: a trip started on a low battery can
        still be driven, as long as the driver is told plainly (lowArrival,
        shown in red) that the first charger is reached on very little.
      */
      if (!lowLeg) {
        const floorKm = (soc - HARD_FLOOR_PERCENT) * kmPerPercent
        const rescue = (mustStop && legTo(mustStop) <= floorKm ? [mustStop] : candidates)
          .filter((c) => c.atKm > positionKm + 0.5 && legTo(c) <= floorKm && (!mustStop || c.atKm <= mustStop.atKm))
          .pop()
        if (rescue) {
          lowLeg = true
          forced = rescue
          continue
        }
      }

      // A stop the driver asked for that the car cannot get to.
      if (mustStop) {
        return fail(
          `${mustStop.station.name} is about ${round(legTo(mustStop))} km on from ${fromLabel}, more than the charge allows, and no listed charger before it is in reach. Remove it, or choose a stop closer to ${fromLabel}.`,
        )
      }

      // Not reachable even dipping into the reserve? Then say why plainly.
      if (soc - needPercent > 0) {
        // The destination is within the battery, just not above the reserve,
        // and there is no charger to top up at. That is a real trip with a
        // thin margin rather than an impossible one.
        const arrival = soc - needPercent
        legs.push({ from: fromLabel, to: destinationName, km: round(toDestinationKm), startPercent: round(soc), endPercent: round(arrival) })
        warnings.push(
          `You would arrive with about ${round(arrival)}%, below the ${arriveMin}% this plan keeps for arrival, and there is no listed charger on the way to top up. Charge more before you set off.`,
        )
        return {
          status: 'ok',
          reason: null,
          stops,
          legs,
          arrivalPercent: round(arrival),
          totalChargingMinutes: sumMinutes(stops),
          warnings,
          usableRangeKm: round(usableRangeKm),
          stopMin,
          arriveMin,
        }
      }

      if (stops.length === 0 && soc <= HARD_FLOOR_PERCENT) {
        return fail(
          `Starting at ${round(soc)}% leaves almost nothing to drive on, and no listed charger is close enough to reach. Charge before you set off.`,
        )
      }
      return fail(
        `No listed charger your car can use is within reach between ${fromLabel} and ${destinationName}. With about ${round(Math.max(0, reachKm))} km of usable charge, the next ${round(toDestinationKm)} km cannot be covered on the chargers we know of.`,
      )
    }

    // ── Drive there.
    const legKm = legTo(next)
    const arrival = soc - legKm / kmPerPercent
    legs.push({ from: fromLabel, to: next.station.name, km: round(legKm), startPercent: round(soc), endPercent: round(arrival) })

    // ── Charge only as much as is needed, and no more than the target.
    const remainingKm = totalDistanceKm - next.atKm + next.detourKm
    const neededToFinish = remainingKm / kmPerPercent + arriveMin
    let departure = Math.min(TARGET_PERCENT, Math.ceil(neededToFinish))
    // Arriving above the target (a big battery, a short hop): charge to 100
    // rather than "charge" to a lower figure than the one already in the car.
    if (departure <= arrival) departure = Math.min(100, Math.max(Math.ceil(arrival) + 1, Math.ceil(neededToFinish)))
    // A stop the driver chose is a real charge, not a token one: the plan
    // would otherwise add only what the rest of the trip needs, which can be
    // nothing at all. Up to the usual target, or more if the trip needs it.
    if (mustReach && arrival < TARGET_PERCENT) departure = Math.min(100, Math.max(TARGET_PERCENT, Math.ceil(neededToFinish)))

    /*
      The levels offered here, and the one used: the driver's pick if they
      made one, otherwise the smallest offered level that covers what the plan
      worked out (so the plan and the boxes on screen always agree).
    */
    const levels = chargeOptions(arrival)
    const picked = chargeTo[next.station.id]
    const chosenByDriver = typeof picked === 'number' && picked > arrival && picked <= 100
    if (chosenByDriver) departure = picked
    else if (levels.length > 0) departure = levels.find((level) => level >= departure) ?? levels[levels.length - 1]!

    const stop: PlanStop<T> = {
      order: stops.length + 1,
      station: next.station,
      distanceFromPreviousKm: Math.max(1, round(legKm)),
      arrivalBatteryPercent: round(arrival),
      departureBatteryPercent: round(departure),
      chargingTimeMinutes: null,
      chargeKw: next.fit.carLimitKw ? Math.min(next.fit.chargerKw, next.fit.carLimitKw) : next.fit.chargerKw,
      mode: next.fit.mode,
      note: next.fit.note,
      options: withChosen(levels, Math.round(departure)),
      chosenByDriver,
      lowArrival: arrival < stopMin,
    }
    stop.chargingTimeMinutes = recharge(vehicle, stop.arrivalBatteryPercent, stop.departureBatteryPercent, stop, next.fit)
    stops.push(stop)

    if (stop.chargingTimeMinutes === null) {
      warnings.push(`We could not estimate the charge time at ${next.station.name}.`)
    }

    soc = stop.departureBatteryPercent
    positionKm = next.atKm
    detourHere = next.detourKm
    fromLabel = next.station.name
    bumped = false
    forced = undefined
    lowLeg = false
  }

  return fail('This journey needs more stops than the planner will chain together.')
}

/** Minutes on the charger between two levels, or null if it cannot be estimated. */
function recharge<T extends PlanStation>(
  vehicle: PlanVehicle,
  fromPct: number,
  toPct: number,
  stop: PlanStop<T>,
  fit?: Fit,
): number | null {
  const chosen = fit ?? bestFit(vehicle, stop.station.connectors)
  if (!chosen || toPct <= fromPct) return null
  const estimate = estimateCharge({
    batteryKwh: vehicle.batteryKwh,
    fromPct: Math.max(0, fromPct),
    toPct: Math.min(100, toPct),
    mode: chosen.mode,
    chargerKw: chosen.chargerKw,
    carLimitKw: chosen.carLimitKw,
    ratePerKwh: null,
  })
  return estimate.ok ? Math.round(estimate.minutes) : null
}

function sumMinutes<T extends PlanStation>(stops: PlanStop<T>[]): number {
  return stops.reduce((sum, stop) => sum + (stop.chargingTimeMinutes ?? 0), 0)
}

// ─── Where the journey starts and ends ──────────────────────────────

/**
 * Straight-line kilometres to road kilometres.
 *
 * Roads bend. Checked against the distances recorded by hand in
 * route-distances.ts, the ratio sits a little over 1.2 on the motorway runs and
 * higher into the hills; 1.25 is the middle of that and is only used for a pair
 * the table does not hold.
 */
export const ROAD_WINDING_FACTOR = 1.25

export type Journey =
  | { ok: true; origin: Coordinates; destination: Coordinates; totalDistanceKm: number }
  | { ok: false; message: string }

/**
 * The two ends of a trip and the road distance between them.
 *
 * A known city pair gets the distance recorded by hand, so the journey a route
 * card advertised is the journey that comes back; any other pair of mapped
 * cities gets the straight line opened out by the winding factor. A place we do
 * not have coordinates for is an error, never a guessed distance.
 */
export function resolveJourney(
  originName: string,
  destinationName: string,
  lookup: (name: string) => Coordinates | null,
  roadDistance: (from: string, to: string) => number | null,
  haversine: (a: Coordinates, b: Coordinates) => number,
): Journey {
  const origin = lookup(originName)
  const destination = lookup(destinationName)
  if (!origin || !destination) {
    return {
      ok: false,
      message: `We do not have ${!origin ? originName.trim() : destinationName.trim()} on the map yet, so we cannot work out this journey.`,
    }
  }
  const totalDistanceKm =
    roadDistance(originName, destinationName) ?? Math.round(haversine(origin, destination) * ROAD_WINDING_FACTOR)
  if (!(totalDistanceKm > 0)) {
    return { ok: false, message: 'Pick two different places to plan a journey between.' }
  }
  return { ok: true, origin, destination, totalDistanceKm }
}

// ─── The planner's car ──────────────────────────────────────────────

/**
 * A catalogue car as the planner needs it: the selector's EVModel plus the two
 * charging figures kept apart.
 *
 * EVModel folds them into one `chargingSpeedKw` ("peak DC where the car has
 * it, AC otherwise"), which is how an AC-only car came to be planned as if it
 * fast-charged. Null means the catalogue has no figure — for DC that is read as
 * "cannot DC-charge", which is what a missing DC figure means for every car in
 * the catalogue that lacks one.
 */
export interface RouteVehicle extends EVModel {
  dcKw: number | null
  acKw: number | null
}

export function toPlanVehicle(vehicle: RouteVehicle): PlanVehicle {
  return {
    rangeKm: vehicle.rangeKm,
    batteryKwh: vehicle.batteryCapacityKwh,
    dcKw: vehicle.dcKw,
    acKw: vehicle.acKw,
    connectorTypes: vehicle.connectorTypes,
  }
}

/** "BYD Atto 3" — the name shown on a result and stored with a saved route. */
export function vehicleName(vehicle: Pick<EVModel, 'make' | 'model'>): string {
  return `${vehicle.make} ${vehicle.model}`
}

/**
 * "a" or "an" before a car name, by sound: "an MG ZS EV", "an Ioniq 5",
 * "a BYD Seal". Initialisms that open with a vowel sound (M, N, F…) take "an".
 */
export function withArticle(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? ''
  const vowelSound =
    /^[aeiou]/i.test(first) ||
    (/^[A-Z]{2,}$/.test(first.replace(/[^A-Za-z]/g, '')) && /^[AEFHILMNORSX]/.test(first))
  return `${vowelSound ? 'an' : 'a'} ${name}`
}
