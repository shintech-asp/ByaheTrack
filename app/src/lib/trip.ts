import type { LngLat, Place, Route } from '../types'
import { haversine } from './geo'

/** Id of the place nearest to a point (used for the demo "current location"). */
export function nearestPlaceId(places: Place[], at: LngLat): string {
  const sorted = [...places].sort((a, b) => haversine(at, [a.lng, a.lat]) - haversine(at, [b.lng, b.lat]))
  return sorted[0]?.id ?? ''
}

/**
 * Which way a vehicle on this route must travel to get from one stop to another:
 * 1 = along the route, -1 = against it, null = the route does not serve this trip.
 * Loop routes only run one way, but keep going round, so they reach every other stop.
 */
export function tripDirection(route: Route, fromPlaceId: string, toPlaceId: string): 1 | -1 | null {
  const a = route.stops.findIndex((s) => s.placeId === fromPlaceId)
  const b = route.stops.findIndex((s) => s.placeId === toPlaceId)
  if (a < 0 || b < 0 || a === b) return null
  if (route.isLoop) return 1
  return b > a ? 1 : -1
}

export interface Leg {
  route: Route
  fromPlaceId: string
  toPlaceId: string
  dir: 1 | -1
}

/** Fare share, minutes and stops for one ride between two stops of a route (loops wrap around). */
export function legMetrics(route: Route, fromPlaceId: string, toPlaceId: string) {
  const a = route.stops.findIndex((s) => s.placeId === fromPlaceId)
  const b = route.stops.findIndex((s) => s.placeId === toPlaceId)
  const sa = route.stops[a]
  const sb = route.stops[b]
  let frac = Math.abs(sb.fraction - sa.fraction)
  let minutes = Math.abs(sb.minutes - sa.minutes)
  let stopsBetween = Math.abs(b - a)
  if (route.isLoop && b < a) {
    const ref = route.stops.find((s) => s.fraction > 0.05)
    const total = ref ? ref.minutes / ref.fraction : 10
    frac = 1 - sa.fraction + sb.fraction
    minutes = Math.round(total * frac)
    stopsBetween = route.stops.length - a + b
  }
  return {
    fare: Math.round(route.minFare + (route.maxFare - route.minFare) * Math.min(1, frac)),
    minutes: Math.max(1, minutes),
    stopsBetween,
  }
}

/**
 * Finds the rides that get you from one place to another with the fewest transfers (up to maxTransfers).
 * Returns every itinerary with that fewest number of legs; each is one or more rides in order.
 */
export function planLegs(routes: Route[], from: string, to: string, maxTransfers = 3): Leg[][] {
  if (!from || !to || from === to) return []
  const published = routes.filter((r) => r.status === 'published')
  interface State {
    place: string
    legs: Leg[]
    used: Set<string>
    seen: Set<string>
  }
  let frontier: State[] = [{ place: from, legs: [], used: new Set(), seen: new Set([from]) }]
  for (let n = 1; n <= maxTransfers + 1; n++) {
    const found: Leg[][] = []
    const next: State[] = []
    for (const st of frontier) {
      for (const r of published) {
        if (st.used.has(r.id) || !r.stops.some((s) => s.placeId === st.place)) continue
        for (const stop of r.stops) {
          const dir = tripDirection(r, st.place, stop.placeId)
          if (!dir) continue
          const legs = [...st.legs, { route: r, fromPlaceId: st.place, toPlaceId: stop.placeId, dir }]
          if (stop.placeId === to) found.push(legs)
          else if (!st.seen.has(stop.placeId))
            next.push({ place: stop.placeId, legs, used: new Set([...st.used, r.id]), seen: new Set([...st.seen, stop.placeId]) })
        }
      }
    }
    if (found.length) return found
    frontier = next
  }
  return []
}
